[CmdletBinding()]
param(
  [string]$BuildCacheDir = '',
  [switch]$Quiet
)

$ErrorActionPreference = 'Stop'

$resolvedCacheDir = if ($BuildCacheDir) {
  $BuildCacheDir
} elseif ($env:ORCA_BUILD_CACHE_DIR) {
  $env:ORCA_BUILD_CACHE_DIR
} else {
  'C:\orca-build-seanettle'
}

$loadedFromCacheScript = $false
$cacheEnvScript = Join-Path $resolvedCacheDir 'env.ps1'
if (Test-Path $cacheEnvScript) {
  $b = $resolvedCacheDir
  . $cacheEnvScript
  $env:ORCA_BUILD_CACHE_DIR = $resolvedCacheDir
  $loadedFromCacheScript = $true
} else {
  $env:ORCA_BACKGROUND_LAUNCH = '1'
  $env:NO_PROXY = if ($env:NO_PROXY) { $env:NO_PROXY } else { 'localhost,127.0.0.1' }
  $env:ELECTRON_GET_USE_PROXY = '1'
  $env:CARGO_BUILD_JOBS = if ($env:CARGO_BUILD_JOBS) { $env:CARGO_BUILD_JOBS } else { '4' }
}

function Add-PathIfExists([string]$DirPath) {
  if ($DirPath -and (Test-Path $DirPath)) {
    $segments = ($env:PATH -split ';') | Where-Object { $_ }
    if ($segments -notcontains $DirPath) {
      $env:PATH = "$DirPath;$env:PATH"
    }
  }
}

# Fallback probe for key toolchains when cache env.ps1 is absent or moved on another Windows host.
if (-not $loadedFromCacheScript) {
  $nodeCandidates = @(
    (Join-Path $resolvedCacheDir 'node-v24.24.0-win-x64'),
    "$env:ProgramFiles\nodejs"
  )
  foreach ($dir in $nodeCandidates) { Add-PathIfExists $dir }

  $cargoBinCandidates = @(
    (Join-Path $resolvedCacheDir 'cargo\bin'),
    "$env:USERPROFILE\.cargo\bin"
  )
  foreach ($dir in $cargoBinCandidates) {
    if (Test-Path $dir) {
      Add-PathIfExists $dir
      if (-not $env:CARGO_HOME) { $env:CARGO_HOME = Split-Path $dir -Parent }
      break
    }
  }
  if (-not $env:RUSTUP_HOME -and (Test-Path "$env:USERPROFILE\.rustup")) {
    $env:RUSTUP_HOME = "$env:USERPROFILE\.rustup"
  }
}

if (-not $env:npm_config_python -or -not (Test-Path $env:npm_config_python)) {
  $pyCandidates = @(
    'C:\ServBay\packages\python\current\python.exe',
    "$env:LOCALAPPDATA\Programs\Python\Python313\python.exe",
    "$env:LOCALAPPDATA\Programs\Python\Python312\python.exe"
  )
  foreach ($py in $pyCandidates) {
    if (Test-Path $py) {
      $env:npm_config_python = $py
      break
    }
  }
}

# Expose Git ucrt64 bin so `connect.exe` is available for SSH-over-proxy when needed.
Add-PathIfExists 'C:\Program Files\Git\ucrt64\bin'

if (-not $env:ORCA_USER_DATA) {
  $env:ORCA_USER_DATA = "$env:APPDATA\orca"
}

if (-not $Quiet) {
  $nodeCmd = Get-Command node -ErrorAction SilentlyContinue
  $nodeVer = if ($nodeCmd) { & $nodeCmd.Source -v 2>$null } else { 'missing' }
  $pnpmCmd = Get-Command pnpm -ErrorAction SilentlyContinue
  $cargoCmd = Get-Command cargo -ErrorAction SilentlyContinue
  $missing = @()
  if (-not $nodeCmd -or $nodeVer -notlike 'v24.*') { $missing += "Node 24 (current: $nodeVer)" }
  if (-not $pnpmCmd) { $missing += 'pnpm' }
  if (-not $cargoCmd) { $missing += 'Rust/cargo (only needed for -Full or desktop native build)' }
  if ($missing.Count -gt 0) {
    Write-Warning "[xt-win-env] Missing or mismatched toolchains: $($missing -join ', '). Update AGENTS.md & docs/agents-md-refs/myorca-builds-and-custom-changes.md after installing."
  }
}

[CmdletBinding()]
param(
  [ValidateSet('all', 'web', 'server', 'restart', 'stop', 'status')]
  [string]$Mode = 'all',
  [switch]$Fast,
  [switch]$Full,
  [switch]$NoRestart,
  [switch]$OmitAgentBrowser,
  [int]$Port = 6768,
  [string]$Bind = '0.0.0.0',
  [string]$UserData = ''
)

$ErrorActionPreference = 'Stop'
$buildEnv = 'C:\orca-build-seanettle\env.ps1'
if (Test-Path $buildEnv) {
  $b = 'C:\orca-build-seanettle'
  . $buildEnv
}

$env:ORCA_BACKGROUND_LAUNCH = '1'
if ($UserData) {
  $env:ORCA_USER_DATA = $UserData
} elseif (-not $env:ORCA_USER_DATA) {
  $env:ORCA_USER_DATA = "$env:APPDATA\orca"
}

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot '..\..\..')
$entryScript = Join-Path $PSScriptRoot 'xt-web-build-and-serve.mjs'

$nodeArgs = @(
  '--disable-warning=MODULE_TYPELESS_PACKAGE_JSON',
  $entryScript,
  '--mode', $Mode,
  '--port', "$Port",
  '--bind', $Bind,
  '--user-data', $env:ORCA_USER_DATA
)
if ($Fast) { $nodeArgs += '--fast' }
if ($Full) { $nodeArgs += '--full' }
if ($NoRestart) { $nodeArgs += '--no-restart' }
if ($OmitAgentBrowser) { $nodeArgs += '--omit-agent-browser' }

Push-Location $repoRoot
try {
  & node @nodeArgs
  exit $LASTEXITCODE
} finally {
  Pop-Location
}

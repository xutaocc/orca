import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import process from 'node:process'

const POLL_INTERVAL_MS = 250

export function resolveDefaultUserDataDir() {
  if (process.env.ORCA_USER_DATA) {
    return process.env.ORCA_USER_DATA
  }
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || join(homedir(), 'AppData', 'Roaming')
    return join(appData, 'orca')
  }
  if (process.platform === 'darwin') {
    return join(homedir(), 'Library', 'Application Support', 'orca')
  }
  const xdgConfig = process.env.XDG_CONFIG_HOME || join(homedir(), '.config')
  const desktopDir = join(xdgConfig, 'orca')
  return existsSync(desktopDir) ? desktopDir : join(homedir(), '.orca')
}

export function findDesktopProcesses() {
  if (process.platform === 'win32') {
    const cmd = [
      "Get-CimInstance Win32_Process -Filter \"Name = 'Orca.exe' OR Name = 'myOrca.exe'\" -ErrorAction SilentlyContinue",
      "| Where-Object { $_.CommandLine -notmatch '--serve|browser-sidecar-profile|daemon-entry\\.js' }",
      '| Select-Object -ExpandProperty ProcessId'
    ].join(' ')
    const res = spawnSync('powershell.exe', ['-NoProfile', '-Command', cmd], {
      encoding: 'utf8',
      windowsHide: true
    })
    return parsePidLines(res.stdout)
  }
  const res = spawnSync(
    'pgrep',
    ['-f', 'myOrca\\.app/Contents/MacOS/|Orca\\.app/Contents/MacOS/'],
    {
      encoding: 'utf8'
    }
  )
  return parsePidLines(res.stdout)
}

export function findPortListenerPids(port) {
  if (process.platform === 'win32') {
    const cmd = `Get-NetTCPConnection -LocalPort ${port} -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique`
    const res = spawnSync('powershell.exe', ['-NoProfile', '-Command', cmd], {
      encoding: 'utf8',
      windowsHide: true
    })
    return parsePidLines(res.stdout)
  }
  const res = spawnSync('lsof', ['-ti', `tcp:${port}`, '-sTCP:LISTEN'], { encoding: 'utf8' })
  return parsePidLines(res.stdout)
}

function parsePidLines(output) {
  return String(output || '')
    .split(/\r?\n/)
    .map((line) => Number.parseInt(line.trim(), 10))
    .filter((pid) => Number.isInteger(pid) && pid > 0 && pid !== process.pid)
}

function killPid(pid) {
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], {
      stdio: 'ignore',
      windowsHide: true
    })
    return
  }
  try {
    process.kill(pid, 'SIGTERM')
  } catch {
    // Process already exited.
  }
}

export async function stopPortListeners(port, timeoutMs = 6000) {
  if (process.platform === 'win32') {
    const script = [
      `$pids = @(Get-NetTCPConnection -LocalPort ${port} -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique | Where-Object { $_ -gt 0 -and $_ -ne ${process.pid} })`,
      'if ($pids.Count -eq 0) { exit 0 }',
      'foreach ($p in $pids) { taskkill /PID $p /T /F 2>$null | Out-Null; Write-Output $p }',
      `$deadline = [DateTime]::UtcNow.AddMilliseconds(${timeoutMs})`,
      `while ([DateTime]::UtcNow -lt $deadline) { if (-not (Get-NetTCPConnection -LocalPort ${port} -State Listen -ErrorAction SilentlyContinue)) { exit 0 }; Start-Sleep -Milliseconds 150 }`,
      'exit 2'
    ].join('; ')
    const res = spawnSync('powershell.exe', ['-NoProfile', '-Command', script], {
      encoding: 'utf8',
      windowsHide: true
    })
    if (res.status === 2) {
      throw new Error(`Port ${port} is still held after ${timeoutMs}ms`)
    }
    return parsePidLines(res.stdout)
  }
  const initialPids = findPortListenerPids(port)
  if (initialPids.length === 0) {
    return []
  }
  for (const pid of initialPids) {
    killPid(pid)
  }
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (findPortListenerPids(port).length === 0) {
      return initialPids
    }
    await sleep(POLL_INTERVAL_MS)
  }
  const remaining = findPortListenerPids(port)
  throw new Error(`Port ${port} is still held by PID(s): ${remaining.join(', ')}`)
}

export function startDetachedOrcad({ root, bind, port, userDataDir, logPath }) {
  const orcadEntry = join(root, 'out', 'orcad', 'orcad.js')
  const webRoot = join(root, 'out', 'web')
  if (!existsSync(orcadEntry)) {
    throw new Error(`Missing orcad entry: ${orcadEntry}. Run with --full first.`)
  }
  if (!existsSync(join(webRoot, 'web-index.html'))) {
    throw new Error(`Missing web client build: ${join(webRoot, 'web-index.html')}.`)
  }
  mkdirSync(dirname(logPath), { recursive: true })
  writeFileSync(logPath, '')
  const logFd = openSync(logPath, 'a')
  const child = spawn(
    process.execPath,
    [orcadEntry, '--bind', bind, '--port', String(port), '--web-client-root', webRoot],
    {
      cwd: root,
      detached: true,
      windowsHide: true,
      stdio: ['ignore', logFd, logFd],
      env: {
        ...process.env,
        ORCA_BACKGROUND_LAUNCH: '1',
        ORCA_USER_DATA: userDataDir
      }
    }
  )
  child.unref()
  return child.pid
}

export async function waitForHttpReady(port, logPath, timeoutMs = 20_000) {
  const url = `http://127.0.0.1:${port}/`
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1500) })
      if (response.ok) {
        const html = await response.text()
        const titleMatch = html.match(/<title>([^<]+)<\/title>/i)
        const logText = existsSync(logPath) ? readFileSync(logPath, 'utf8') : ''
        const webUrlMatch = logText.match(/^Web client URL:\s*(.+)$/m)
        return {
          status: response.status,
          title: titleMatch?.[1] ?? 'unknown',
          webClientUrl: webUrlMatch?.[1]?.trim() ?? null,
          pids: findPortListenerPids(port)
        }
      }
    } catch {
      // Server still booting.
    }
    await sleep(POLL_INTERVAL_MS)
  }
  const tail = existsSync(logPath) ? readFileSync(logPath, 'utf8').slice(-1500) : ''
  throw new Error(`Timed out waiting for ${url} to become ready.\n${tail}`)
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

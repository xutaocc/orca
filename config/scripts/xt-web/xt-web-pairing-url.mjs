#!/usr/bin/env node
/**
 * Cross-platform (Windows / macOS / Linux) script to fetch a fresh Orca Web pairing URL
 * directly from the running local `orcad` / Orca runtime via local IPC (`orca-runtime.json`).
 *
 * Usage:
 *   node config/scripts/xt-web/xt-web-pairing-url.mjs
 *   node config/scripts/xt-web/xt-web-pairing-url.mjs --open
 *   node config/scripts/xt-web/xt-web-pairing-url.mjs --lan
 *   node config/scripts/xt-web/xt-web-pairing-url.mjs --host 10.166.166.12
 *   node config/scripts/xt-web/xt-web-pairing-url.mjs --rotate --url-only
 */

import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { createConnection } from 'node:net'
import { homedir, networkInterfaces } from 'node:os'
import { join, resolve } from 'node:path'
import process from 'node:process'

const ROOT = resolve(import.meta.dirname, '../../..')

function resolveDefaultUserDataDir() {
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

function detectLanIpv4() {
  const nets = networkInterfaces()
  for (const entries of Object.values(nets)) {
    for (const entry of entries ?? []) {
      if (entry.family === 'IPv4' && !entry.internal) {
        return entry.address
      }
    }
  }
  return '127.0.0.1'
}

function parseArgs(argv) {
  const opts = {
    address: '127.0.0.1',
    userDataDir: resolveDefaultUserDataDir(),
    rotate: false,
    open: false,
    copy: true,
    urlOnly: false,
    json: false
  }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '-h' || arg === '--help') {
      console.log(`Usage: node config/scripts/xt-web/xt-web-pairing-url.mjs [options]

Options:
  --host <ip>         Target host address in pairing URL (default: 127.0.0.1)
  --lan               Auto-detect non-loopback LAN IPv4 address
  --user-data <dir>   Override ORCA_USER_DATA directory
  --rotate            Force-rotate pairing ticket before returning
  --open              Open the Web Client URL in the default browser
  --no-copy           Do not copy the Web Client URL to clipboard
  --url-only          Print only the Web Client URL (for piping/scripts)
  --json              Print full JSON response`)
      process.exit(0)
    } else if (arg === '--lan') {
      opts.address = detectLanIpv4()
    } else if (arg === '--host' && argv[i + 1]) {
      opts.address = argv[++i]
    } else if (arg.startsWith('--host=')) {
      opts.address = arg.slice('--host='.length)
    } else if (arg === '--user-data' && argv[i + 1]) {
      opts.userDataDir = resolve(argv[++i])
    } else if (arg.startsWith('--user-data=')) {
      opts.userDataDir = resolve(arg.slice('--user-data='.length))
    } else if (arg === '--rotate') {
      opts.rotate = true
    } else if (arg === '--open') {
      opts.open = true
    } else if (arg === '--no-copy') {
      opts.copy = false
    } else if (arg === '--url-only') {
      opts.urlOnly = true
    } else if (arg === '--json') {
      opts.json = true
    } else {
      throw new Error(`Unknown option: ${arg}`)
    }
  }
  return opts
}

function callLocalRuntimeRpc(endpoint, payload, timeoutMs = 5000) {
  return new Promise((resolvePromise, reject) => {
    const socket = createConnection(endpoint)
    let buffer = ''
    let settled = false
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true
        socket.destroy()
        reject(new Error(`Timed out after ${timeoutMs}ms waiting for local Orca runtime RPC`))
      }
    }, timeoutMs)

    const finish = (fn, value) => {
      if (settled) {
        return
      }
      settled = true
      clearTimeout(timer)
      socket.end()
      fn(value)
    }

    socket.on('connect', () => {
      socket.write(`${JSON.stringify(payload)}\n`)
    })
    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8')
      const newlineIndex = buffer.indexOf('\n')
      if (newlineIndex !== -1) {
        const line = buffer.slice(0, newlineIndex).trim()
        try {
          finish(resolvePromise, JSON.parse(line))
        } catch (error) {
          finish(reject, error)
        }
      }
    })
    socket.on('error', (error) => {
      finish(reject, error)
    })
    socket.on('end', () => {
      if (!settled) {
        finish(reject, new Error('Local Orca runtime closed connection without a response'))
      }
    })
  })
}

function readFallbackUrlFromLogs() {
  const candidates = [
    join(ROOT, 'out', 'xt-web-server.log'),
    join(homedir(), '.myorca_web', 'autostart.log'),
    join(homedir(), '.myorca_web', 'orcad.log')
  ]
  for (const logPath of candidates) {
    if (!existsSync(logPath)) {
      continue
    }
    const content = readFileSync(logPath, 'utf8')
    const matches = content.match(/http:\/\/[^\s]+#pairing=[^\s]+/g)
    if (matches && matches.length > 0) {
      return { webClientUrl: matches.at(-1), source: logPath }
    }
  }
  return null
}

function copyToClipboard(text) {
  if (process.platform === 'win32') {
    const res = spawnSync('clip', [], { input: text, encoding: 'utf8', windowsHide: true })
    return res.status === 0
  }
  if (process.platform === 'darwin') {
    const res = spawnSync('pbcopy', [], { input: text, encoding: 'utf8' })
    return res.status === 0
  }
  for (const [cmd, args] of [
    ['wl-copy', []],
    ['xclip', ['-selection', 'clipboard']],
    ['xsel', ['--clipboard', '--input']]
  ]) {
    const res = spawnSync(cmd, args, { input: text, encoding: 'utf8' })
    if (res.status === 0) {
      return true
    }
  }
  return false
}

function openInBrowser(url) {
  if (process.platform === 'win32') {
    spawn('cmd.exe', ['/c', 'start', '', url], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true
    }).unref()
    return
  }
  const cmd = process.platform === 'darwin' ? 'open' : 'xdg-open'
  spawn(cmd, [url], { detached: true, stdio: 'ignore' }).unref()
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  const runtimeMetaPath = join(opts.userDataDir, 'orca-runtime.json')

  let result = null
  let pid = null
  let source = 'live-rpc'

  if (existsSync(runtimeMetaPath)) {
    try {
      const meta = JSON.parse(readFileSync(runtimeMetaPath, 'utf8'))
      pid = meta.pid ?? null
      const ipc = (meta.transports ?? []).find((t) => t.kind === 'named-pipe' || t.kind === 'unix')
      if (!ipc?.endpoint || !meta.authToken) {
        throw new Error('orca-runtime.json is missing local IPC transport or authToken')
      }
      const resp = await callLocalRuntimeRpc(ipc.endpoint, {
        id: `xt-pair-${Date.now()}`,
        authToken: meta.authToken,
        method: 'pairing.createOffer',
        params: {
          scope: 'runtime',
          address: opts.address,
          ...(opts.rotate ? { rotate: true } : {})
        }
      })
      if (!resp.ok || !resp.result?.available || !resp.result?.webClientUrl) {
        throw new Error(resp.error?.message || 'pairing.createOffer returned unavailable')
      }
      result = resp.result
    } catch (error) {
      const fallback = readFallbackUrlFromLogs()
      if (!fallback) {
        console.error(
          `[xt-pair] Failed to query running Orca runtime: ${error instanceof Error ? error.message : String(error)}`
        )
        console.error(`[xt-pair] ORCA_USER_DATA=${opts.userDataDir}`)
        console.error('[xt-pair] Please confirm orcad (port 6768) or Orca desktop is running.')
        process.exit(1)
      }
      source = `log-fallback (${fallback.source})`
      result = { webClientUrl: fallback.webClientUrl }
    }
  } else {
    const fallback = readFallbackUrlFromLogs()
    if (!fallback) {
      console.error(`[xt-pair] Not found: ${runtimeMetaPath}`)
      console.error('[xt-pair] Please start orcad (port 6768) or Orca desktop first.')
      process.exit(1)
    }
    source = `log-fallback (${fallback.source})`
    result = { webClientUrl: fallback.webClientUrl }
  }

  const webClientUrl = result.webClientUrl
  const copied = opts.copy ? copyToClipboard(webClientUrl) : false

  if (opts.open) {
    openInBrowser(webClientUrl)
  }

  if (opts.json) {
    console.log(
      JSON.stringify(
        {
          source,
          userDataDir: opts.userDataDir,
          pid,
          copied,
          endpoint: result.endpoint ?? null,
          deviceId: result.deviceId ?? null,
          webClientUrl,
          pairingUrl: result.pairingUrl ?? null
        },
        null,
        2
      )
    )
    return
  }

  if (opts.urlOnly) {
    console.log(webClientUrl)
    return
  }

  console.log(`Source:          ${source}${pid ? ` (PID ${pid})` : ''}`)
  console.log(`ORCA_USER_DATA:  ${opts.userDataDir}`)
  if (result.endpoint) {
    console.log(`WS Endpoint:     ${result.endpoint}`)
  }
  console.log(`Clipboard:       ${copied ? 'Copied Web Client URL' : 'Not copied'}`)
  console.log('')
  console.log('Web Client URL:')
  console.log(webClientUrl)
  if (result.pairingUrl) {
    console.log('')
    console.log('Pairing URL:')
    console.log(result.pairingUrl)
  }
}

main().catch((error) => {
  console.error(`[xt-pair] ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
})

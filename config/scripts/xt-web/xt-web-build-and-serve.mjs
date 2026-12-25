#!/usr/bin/env node
import { spawn } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { join, resolve } from 'node:path'
import { performance } from 'node:perf_hooks'
import process from 'node:process'
import { ORCAD_VERSION_FILENAME } from '../../../src/shared/remote-runtime/orcad-distribution/orcad-artifacts.ts'
import { orcadAgentBrowserNativeName } from '../../../src/shared/remote-runtime/orcad-distribution/orcad-agent-browser-name.ts'
import { computeOrcadFullVersion } from '../orcad-distribution/server-bundle/orcad-artifact-version.mjs'
import { buildOrcadNodeJavaScript } from '../orcad-distribution/server-bundle/orcad-node-javascript.mjs'
import {
  findDesktopProcesses,
  findPortListenerPids,
  resolveDefaultUserDataDir,
  startDetachedOrcad,
  stopPortListeners,
  waitForHttpReady
} from './xt-web-process.mjs'

const ROOT = resolve(import.meta.dirname, '../../..')
const VALID_MODES = new Set(['all', 'web', 'server', 'restart', 'stop', 'status'])

function parseOptions(argv) {
  const options = {
    mode: 'all',
    fast: false,
    full: false,
    restart: true,
    bind: '0.0.0.0',
    port: 6768,
    userDataDir: resolveDefaultUserDataDir(),
    omitAgentBrowser: false
  }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--help' || arg === '-h') {
      printUsage()
      process.exit(0)
    } else if (arg.startsWith('--mode=')) {
      options.mode = arg.slice('--mode='.length)
    } else if (arg === '--mode' && argv[i + 1]) {
      options.mode = argv[++i]
    } else if (arg === '--web-only') {
      options.mode = 'web'
    } else if (arg === '--server-only') {
      options.mode = 'server'
    } else if (arg === '--fast') {
      options.fast = true
    } else if (arg === '--full') {
      options.full = true
    } else if (arg === '--no-restart') {
      options.restart = false
    } else if (arg === '--omit-agent-browser') {
      options.omitAgentBrowser = true
    } else if (arg === '--port' && argv[i + 1]) {
      options.port = Number.parseInt(argv[++i], 10)
    } else if (arg === '--bind' && argv[i + 1]) {
      options.bind = argv[++i]
    } else if (arg === '--user-data' && argv[i + 1]) {
      options.userDataDir = resolve(argv[++i])
    } else {
      throw new Error(`Unknown argument: ${arg}`)
    }
  }
  if (!VALID_MODES.has(options.mode)) {
    throw new Error(`Unsupported --mode=${options.mode}. Expected: ${[...VALID_MODES].join(', ')}`)
  }
  if (options.fast && options.full) {
    throw new Error('Cannot combine --fast and --full')
  }
  return options
}

function printUsage() {
  console.log(`Usage: node config/scripts/xt-web/xt-web-build-and-serve.mjs [options]

Options:
  --mode <all|web|server|restart|stop|status>  Default: all
  --web-only                                   Alias for --mode web (no 6768 restart)
  --server-only                                Alias for --mode server
  --fast                                       Disable React Compiler for faster web build (~11s)
  --full                                       Run full build:orcad (native staging + smoke checks)
  --no-restart                                 Build only, do not restart 6768 service
  --omit-agent-browser                         Skip copying 22MB agent-browser in --full mode
  --port <n>                                   HTTP/WS port (default: 6768)
  --bind <ip>                                  Bind address (default: 0.0.0.0)
  --user-data <dir>                            Override ORCA_USER_DATA`)
}

function runNodeScript(scriptRelPath, args = [], extraEnv = {}) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(
      process.execPath,
      ['--disable-warning=MODULE_TYPELESS_PACKAGE_JSON', join(ROOT, scriptRelPath), ...args],
      {
        cwd: ROOT,
        stdio: 'inherit',
        windowsHide: true,
        env: { ...process.env, ORCA_BACKGROUND_LAUNCH: '1', ...extraEnv }
      }
    )
    child.on('error', reject)
    child.on('exit', (code, signal) => {
      if (signal) {
        reject(new Error(`${scriptRelPath} exited with signal ${signal}`))
      } else if (code !== 0) {
        reject(new Error(`${scriptRelPath} failed with exit code ${code}`))
      } else {
        resolvePromise()
      }
    })
  })
}

async function timed(label, timings, fn) {
  const start = performance.now()
  const result = await fn()
  const seconds = (performance.now() - start) / 1000
  timings.push({ label, seconds })
  console.log(`[xt-web] ${label}: ${seconds.toFixed(2)}s`)
  return result
}

function hasReusableOrcadShell() {
  const orcadDir = join(ROOT, 'out', 'orcad')
  return (
    existsSync(join(orcadDir, 'orcad.js')) &&
    existsSync(join(orcadDir, 'orcad-server.js')) &&
    existsSync(join(orcadDir, '.runtime-node')) &&
    existsSync(join(orcadDir, 'node_modules', 'node-pty'))
  )
}

function copyStagingFiles(stagingDir, targetDir) {
  mkdirSync(targetDir, { recursive: true })
  for (const entry of readdirSync(stagingDir, { withFileTypes: true })) {
    const src = join(stagingDir, entry.name)
    const dst = join(targetDir, entry.name)
    if (entry.isDirectory()) {
      copyStagingFiles(src, dst)
    } else {
      copyFileSync(src, dst)
    }
  }
}

function refreshOrcadVersionFile(orcadDir) {
  const targetFile = join(orcadDir, '.server-target')
  if (!existsSync(targetFile)) {
    return
  }
  const buildTarget = readFileSync(targetFile, 'utf8').trim()
  const [targetPlatform, targetArch] = buildTarget.split('-')
  const libc = buildTarget.endsWith('-musl') ? 'musl' : 'glibc'
  const agentBrowserFilename = orcadAgentBrowserNativeName(targetPlatform, targetArch, libc)
  const fullVersion = computeOrcadFullVersion(orcadDir, {
    target: buildTarget,
    agentBrowserFilename
  })
  writeFileSync(join(orcadDir, ORCAD_VERSION_FILENAME), fullVersion)
}

async function buildWebBundle(options, timings) {
  const env = options.fast ? { ORCA_REACT_COMPILER: '0' } : {}
  await timed(options.fast ? 'build:web (fast)' : 'build:web', timings, async () => {
    await runNodeScript('config/scripts/web-build/execution/run-vite-web-build.mjs', [], env)
    await runNodeScript('config/scripts/web-build/execution/verify-web-build.mjs')
  })
}

async function buildServerIncrementalToStaging(stagingDir, timings) {
  rmSync(stagingDir, { recursive: true, force: true })
  mkdirSync(stagingDir, { recursive: true })
  await timed('build:orcad-js (incremental)', timings, () => buildOrcadNodeJavaScript(stagingDir))
}

async function buildServerFull(options, timings) {
  const env = options.omitAgentBrowser ? { ORCAD_OMIT_AGENT_BROWSER: '1' } : {}
  await timed('build:orcad (full)', timings, () =>
    runNodeScript('config/scripts/orcad-distribution/prebuilds/build-orcad-node.mjs', [], env)
  )
}

function assertNoDesktopConflict(port) {
  const desktopPids = findDesktopProcesses()
  if (desktopPids.length > 0 && port === 6768) {
    throw new Error(
      `Desktop Orca is running (PID: ${desktopPids.join(', ')}). Close desktop app before starting 6768 web service to avoid userData lock conflicts.`
    )
  }
}

async function main() {
  const totalStart = performance.now()
  const options = parseOptions(process.argv.slice(2))
  const timings = []
  const logPath = join(ROOT, 'out', 'xt-web-server.log')

  if (options.mode === 'status') {
    const pids = findPortListenerPids(options.port)
    console.log(
      pids.length > 0
        ? `[xt-web] Port ${options.port} is listening (PID: ${pids.join(', ')})`
        : `[xt-web] Port ${options.port} is not listening`
    )
    return
  }

  if (options.mode === 'stop') {
    const stopped = await stopPortListeners(options.port)
    console.log(
      stopped.length > 0
        ? `[xt-web] Stopped port ${options.port} listener(s): ${stopped.join(', ')}`
        : `[xt-web] No listener on port ${options.port}`
    )
    return
  }

  const needWeb = options.mode === 'all' || options.mode === 'web'
  const needServer = options.mode === 'all' || options.mode === 'server'
  const useFullServer = needServer && (options.full || !hasReusableOrcadShell())
  const stagingDir = join(ROOT, 'out', `.xt-orcad-js-staging-${process.pid}`)

  if (needWeb || needServer) {
    await timed('build:packages', timings, () =>
      runNodeScript('config/scripts/workspace-package-build/build-workspace-packages.mjs')
    )
  }

  try {
    if (useFullServer) {
      // Full build replaces out/runtimes/node-*/node.exe which is locked by a running orcad on Windows.
      await timed('stop-old-orcad', timings, () => stopPortListeners(options.port))
    }

    const tasks = []
    if (needWeb) {
      tasks.push(buildWebBundle(options, timings))
    }
    if (needServer) {
      tasks.push(
        useFullServer
          ? buildServerFull(options, timings)
          : buildServerIncrementalToStaging(stagingDir, timings)
      )
    }
    await Promise.all(tasks)

    const shouldRestart =
      options.restart &&
      (options.mode === 'restart' || needServer || findPortListenerPids(options.port).length === 0)

    if (needServer && !useFullServer) {
      await timed('swap-orcad-js', timings, async () => {
        if (shouldRestart) {
          await stopPortListeners(options.port)
        }
        const orcadDir = join(ROOT, 'out', 'orcad')
        copyStagingFiles(stagingDir, orcadDir)
        refreshOrcadVersionFile(orcadDir)
      })
    }

    if (shouldRestart) {
      assertNoDesktopConflict(options.port)
      await timed('restart-orcad', timings, async () => {
        await stopPortListeners(options.port)
        const pid = startDetachedOrcad({
          root: ROOT,
          bind: options.bind,
          port: options.port,
          userDataDir: options.userDataDir,
          logPath
        })
        const ready = await waitForHttpReady(options.port, logPath)
        console.log(
          `[xt-web] Ready: http://127.0.0.1:${options.port}/ (${ready.title}, status=${ready.status}, PID=${ready.pids.join(',') || pid})`
        )
        console.log(`[xt-web] ORCA_USER_DATA=${options.userDataDir}`)
        if (ready.webClientUrl) {
          console.log(`[xt-web] Web client URL: ${ready.webClientUrl}`)
        }
      })
    }
  } finally {
    rmSync(stagingDir, { recursive: true, force: true })
  }

  const totalSeconds = (performance.now() - totalStart) / 1000
  console.log(`[xt-web] Total elapsed: ${totalSeconds.toFixed(2)}s`)
}

main().catch((error) => {
  console.error('[xt-web] Failed:', error instanceof Error ? error.message : error)
  process.exit(1)
})

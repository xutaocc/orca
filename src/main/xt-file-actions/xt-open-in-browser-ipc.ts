import { randomBytes } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { basename } from 'node:path'
import { ipcMain, shell } from 'electron'
import { isFullTrustUIRenderer } from '../ipc/ui'

export type XtOpenInDefaultBrowserRequest =
  | { kind: 'local-path'; filePath: string; fileName?: string; mimeType: string }
  | { kind: 'bytes'; contentBase64: string; fileName: string; mimeType: string }

type PreviewEntry =
  | { kind: 'local-path'; filePath: string; fileName: string; mimeType: string; expiresAt: number }
  | { kind: 'bytes'; bytes: Buffer; fileName: string; mimeType: string; expiresAt: number }

const XT_OPEN_IN_BROWSER_CHANNEL = 'xtFileActions:openInDefaultBrowser'
const ENTRY_TTL_MS = 10 * 60 * 1000
const MAX_PREVIEW_ENTRIES = 24
const MAX_INLINE_BYTES = 100 * 1024 * 1024

function sanitizeInlineFilename(name: string): string {
  const base = basename(name).replace(/[\r\n"\\]/g, '_')
  return base || 'preview'
}

export function registerXtFileActionsHandlers(): () => void {
  const entries = new Map<string, PreviewEntry>()
  let server: Server | null = null
  let serverPort: number | null = null
  let startingServer: Promise<number> | null = null

  const pruneEntries = (): void => {
    const now = Date.now()
    for (const [token, entry] of entries) {
      if (entry.expiresAt <= now) {
        entries.delete(token)
      }
    }
    while (entries.size > MAX_PREVIEW_ENTRIES) {
      const oldest = entries.keys().next().value
      if (!oldest) {
        break
      }
      entries.delete(oldest)
    }
  }

  const handleRequest = (req: IncomingMessage, res: ServerResponse): void => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.statusCode = 405
      res.end()
      return
    }
    const rawPath = (req.url ?? '/').split('?', 1)[0] ?? '/'
    const token = rawPath.split('/').find(Boolean) ?? ''
    const entry = entries.get(token)
    if (!entry || entry.expiresAt <= Date.now()) {
      entries.delete(token)
      res.statusCode = 404
      res.end('Preview expired or not found')
      return
    }

    const safeName = sanitizeInlineFilename(entry.fileName)
    res.setHeader('Content-Type', entry.mimeType || 'application/octet-stream')
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(safeName)}`
    )
    res.setHeader('Cache-Control', 'no-store')

    if (entry.kind === 'bytes') {
      res.setHeader('Content-Length', String(entry.bytes.byteLength))
      if (req.method === 'HEAD') {
        res.end()
        return
      }
      res.end(entry.bytes)
      return
    }

    if (req.method === 'HEAD') {
      void stat(entry.filePath)
        .then((info) => {
          res.setHeader('Content-Length', String(info.size))
          res.end()
        })
        .catch(() => {
          res.statusCode = 404
          res.end()
        })
      return
    }

    const stream = createReadStream(entry.filePath)
    stream.on('error', () => {
      if (!res.headersSent) {
        res.statusCode = 404
        res.end('File unavailable')
      } else {
        res.destroy()
      }
    })
    stream.pipe(res)
  }

  const ensureServerPort = async (): Promise<number> => {
    if (serverPort !== null && server?.listening) {
      return serverPort
    }
    if (startingServer) {
      return startingServer
    }
    startingServer = new Promise<number>((resolve, reject) => {
      const nextServer = createServer(handleRequest)
      nextServer.once('error', (err) => {
        startingServer = null
        reject(err)
      })
      nextServer.listen(0, '127.0.0.1', () => {
        const address = nextServer.address()
        if (!address || typeof address === 'string') {
          nextServer.close()
          startingServer = null
          reject(new Error('Failed to bind local preview server'))
          return
        }
        server = nextServer
        serverPort = address.port
        startingServer = null
        resolve(address.port)
      })
    })
    return startingServer
  }

  ipcMain.handle(
    XT_OPEN_IN_BROWSER_CHANNEL,
    async (event, rawArgs: XtOpenInDefaultBrowserRequest): Promise<{ ok: boolean }> => {
      if (!isFullTrustUIRenderer(event.sender)) {
        return { ok: false }
      }
      pruneEntries()
      const token = randomBytes(24).toString('hex')
      const expiresAt = Date.now() + ENTRY_TTL_MS
      let fileName = 'preview'

      if (rawArgs?.kind === 'local-path') {
        const filePath = typeof rawArgs.filePath === 'string' ? rawArgs.filePath.trim() : ''
        if (!filePath) {
          return { ok: false }
        }
        const info = await stat(filePath)
        if (!info.isFile()) {
          return { ok: false }
        }
        fileName = sanitizeInlineFilename(rawArgs.fileName || basename(filePath))
        entries.set(token, {
          kind: 'local-path',
          filePath,
          fileName,
          mimeType: rawArgs.mimeType || 'application/octet-stream',
          expiresAt
        })
      } else if (rawArgs?.kind === 'bytes') {
        const bytes = Buffer.from(rawArgs.contentBase64 || '', 'base64')
        if (bytes.byteLength > MAX_INLINE_BYTES) {
          throw new Error('文件体积超过浏览器预览上限（100 MB），请直接下载到本地。')
        }
        fileName = sanitizeInlineFilename(rawArgs.fileName || 'preview')
        entries.set(token, {
          kind: 'bytes',
          bytes,
          fileName,
          mimeType: rawArgs.mimeType || 'application/octet-stream',
          expiresAt
        })
      } else {
        return { ok: false }
      }

      const port = await ensureServerPort()
      const url = `http://127.0.0.1:${port}/${token}/${encodeURIComponent(fileName)}`
      await shell.openExternal(url)
      return { ok: true }
    }
  )

  return () => {
    ipcMain.removeHandler?.(XT_OPEN_IN_BROWSER_CHANNEL)
    entries.clear()
    if (server) {
      server.close()
      server = null
      serverPort = null
    }
  }
}

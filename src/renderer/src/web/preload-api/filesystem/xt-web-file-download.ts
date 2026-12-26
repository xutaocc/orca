import {
  decodeBase64ToBytes,
  encodeUtf8ToBytes,
  inferXtBrowserMimeType
} from '@/features/xt-file-actions/xt-file-mime'
import { basename } from '@/lib/path'
import type { PreloadApi } from '../../../../../preload/api-types'
import type { RuntimeFileReadChunkResult } from '../../../../../shared/file-content/runtime-file-read'
import { toRuntimeWorktreeSelector } from '../../../runtime/rpc/targets/runtime-worktree-selector'
import { callRuntimeResult } from '../../runtime/client/web-runtime-calls'
import { resolveRuntimeFilePath } from '../workspaces/web-runtime-worktree-catalog'

const MAX_BROWSER_DOWNLOAD_BYTES = 512 * 1024 * 1024
const READ_CHUNK_BYTES = 512 * 1024
const BLOB_REVOKE_DELAY_MS = 60_000

type PendingBrowserDownload = {
  suggestedName: string
  chunks: Uint8Array<ArrayBuffer>[]
  totalBytes: number
}

function sanitizeDownloadName(suggestedName: string): string {
  const name = basename(suggestedName).trim()
  return name || 'download'
}

export function triggerBrowserBlobDownload(blob: Blob, suggestedName: string): void {
  const safeName = sanitizeDownloadName(suggestedName)
  const objectUrl = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = objectUrl
  anchor.download = safeName
  anchor.rel = 'noopener'
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => {
    URL.revokeObjectURL(objectUrl)
  }, BLOB_REVOKE_DELAY_MS)
}

type WebDownloadFsMethods = Pick<
  PreloadApi['fs'],
  | 'downloadFile'
  | 'saveDownloadedFile'
  | 'startDownloadedFile'
  | 'appendDownloadedFileChunk'
  | 'finishDownloadedFile'
  | 'cancelDownloadedFile'
>

export function createXtWebFileDownloadMethods(): WebDownloadFsMethods {
  const pendingDownloads = new Map<string, PendingBrowserDownload>()
  let nextTransferCounter = 1

  return {
    downloadFile: async ({ filePath }) => {
      const file = await resolveRuntimeFilePath(filePath)
      const worktree = toRuntimeWorktreeSelector(file.worktree.id)
      const chunks: Uint8Array<ArrayBuffer>[] = []
      let totalBytes = 0
      let offset = 0

      for (;;) {
        const chunk = await callRuntimeResult<RuntimeFileReadChunkResult>(
          'files.readChunk',
          {
            worktree,
            relativePath: file.relativePath,
            offset,
            length: READ_CHUNK_BYTES
          },
          60_000
        )
        if (chunk.bytesRead > 0) {
          const bytes = decodeBase64ToBytes(chunk.contentBase64)
          totalBytes += bytes.byteLength
          if (totalBytes > MAX_BROWSER_DOWNLOAD_BYTES) {
            throw new Error('文件体积超过浏览器内存下载上限（512 MB），请使用桌面端下载。')
          }
          chunks.push(bytes)
        }
        offset += chunk.bytesRead
        if (chunk.eof) {
          break
        }
        if (chunk.bytesRead <= 0) {
          throw new Error('Remote download stalled before reaching EOF')
        }
      }

      const name = sanitizeDownloadName(filePath)
      const blob = new Blob(chunks, { type: inferXtBrowserMimeType(name) })
      triggerBrowserBlobDownload(blob, name)
      return { canceled: false, destinationPath: name }
    },

    saveDownloadedFile: async ({ suggestedName, content, encoding }) => {
      const name = sanitizeDownloadName(suggestedName)
      const bytes =
        encoding === 'base64' ? decodeBase64ToBytes(content) : encodeUtf8ToBytes(content)
      if (bytes.byteLength > MAX_BROWSER_DOWNLOAD_BYTES) {
        throw new Error('文件体积超过浏览器内存下载上限（512 MB），请使用桌面端下载。')
      }
      const blob = new Blob([bytes], { type: inferXtBrowserMimeType(name) })
      triggerBrowserBlobDownload(blob, name)
      return { canceled: false, destinationPath: name }
    },

    startDownloadedFile: async ({ suggestedName }) => {
      const name = sanitizeDownloadName(suggestedName)
      const transferId = `xt-web-dl-${Date.now()}-${nextTransferCounter++}`
      pendingDownloads.set(transferId, {
        suggestedName: name,
        chunks: [],
        totalBytes: 0
      })
      return { canceled: false, transferId, destinationPath: name }
    },

    appendDownloadedFileChunk: async ({ transferId, contentBase64 }) => {
      const entry = pendingDownloads.get(transferId)
      if (!entry) {
        throw new Error(`Unknown browser download transfer: ${transferId}`)
      }
      const bytes = decodeBase64ToBytes(contentBase64)
      entry.totalBytes += bytes.byteLength
      if (entry.totalBytes > MAX_BROWSER_DOWNLOAD_BYTES) {
        pendingDownloads.delete(transferId)
        throw new Error('文件体积超过浏览器内存下载上限（512 MB），请使用桌面端下载。')
      }
      entry.chunks.push(bytes)
      return { ok: true }
    },

    finishDownloadedFile: async ({ transferId }) => {
      const entry = pendingDownloads.get(transferId)
      if (!entry) {
        throw new Error(`Unknown browser download transfer: ${transferId}`)
      }
      pendingDownloads.delete(transferId)
      const blob = new Blob(entry.chunks, { type: inferXtBrowserMimeType(entry.suggestedName) })
      triggerBrowserBlobDownload(blob, entry.suggestedName)
      return { canceled: false, destinationPath: entry.suggestedName }
    },

    cancelDownloadedFile: async ({ transferId }) => {
      pendingDownloads.delete(transferId)
      return { ok: true }
    }
  }
}

import { toast } from 'sonner'
import { isPairedWebClientWindow } from '@/app-shell/chrome/desktop-window-chrome'
import { basename } from '@/lib/path'
import { extractIpcErrorMessage } from '@/runtime/errors/ipc-error'
import { isClientLocalRuntimeFile } from '@/runtime/files/reads/runtime-file-default-app-open'
import {
  rangeReadTarget,
  readRemoteRuntimeFileChunk
} from '@/runtime/files/reads/runtime-file-range-client'
import type { RuntimeFileReadArgs } from '@/runtime/files/runtime-file-client-types'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import { decodeBase64ToBytes, encodeBytesToBase64, inferXtBrowserMimeType } from './xt-file-mime'

const MAX_BROWSER_PREVIEW_BYTES = 100 * 1024 * 1024
const PREVIEW_READ_CHUNK_BYTES = 512 * 1024
const PREVIEW_BLOB_URL_CACHE_LIMIT = 16

const previewBlobUrls: string[] = []

function retainPreviewBlobUrl(blob: Blob): string {
  const url = URL.createObjectURL(blob)
  previewBlobUrls.push(url)
  while (previewBlobUrls.length > PREVIEW_BLOB_URL_CACHE_LIMIT) {
    const oldest = previewBlobUrls.shift()
    if (oldest) {
      URL.revokeObjectURL(oldest)
    }
  }
  return url
}

async function readFileChunksToBlob(
  source: RuntimeFileReadArgs,
  mimeType: string
): Promise<{ blob: Blob; bytes: Uint8Array<ArrayBuffer> }> {
  const remote = rangeReadTarget(source)
  const chunks: Uint8Array<ArrayBuffer>[] = []
  let totalBytes = 0
  let offset = 0

  for (;;) {
    const chunk = remote
      ? await readRemoteRuntimeFileChunk(remote, offset, PREVIEW_READ_CHUNK_BYTES)
      : await window.api.fs.readFileChunk({
          filePath: source.filePath,
          offset,
          length: PREVIEW_READ_CHUNK_BYTES,
          connectionId: source.connectionId
        })
    if (chunk.bytesRead > 0) {
      const bytes = decodeBase64ToBytes(chunk.contentBase64)
      totalBytes += bytes.byteLength
      if (totalBytes > MAX_BROWSER_PREVIEW_BYTES) {
        throw new Error('文件体积超过浏览器新标签页预览上限（100 MB），请直接下载到本地。')
      }
      chunks.push(bytes)
    }
    offset += chunk.bytesRead
    if (chunk.eof) {
      break
    }
    if (chunk.bytesRead <= 0) {
      throw new Error('读取文件中断，未能完成加载。')
    }
  }

  const combined = new Uint8Array(new ArrayBuffer(totalBytes))
  let writeOffset = 0
  for (const part of chunks) {
    combined.set(part, writeOffset)
    writeOffset += part.byteLength
  }
  return { blob: new Blob([combined], { type: mimeType }), bytes: combined }
}

function openBlobInNewBrowserTab(blobUrl: string, pendingTab: Window | null): void {
  if (pendingTab && !pendingTab.closed) {
    pendingTab.location.replace(blobUrl)
    return
  }
  const anchor = document.createElement('a')
  anchor.href = blobUrl
  anchor.target = '_blank'
  anchor.rel = 'noopener noreferrer'
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
}

export async function openXtFileInBrowserNewTab(source: RuntimeFileReadArgs): Promise<void> {
  const fileName = basename(source.filePath) || source.filePath
  const mimeType = inferXtBrowserMimeType(source.filePath)

  if (isPairedWebClientWindow()) {
    // Open synchronously inside the click gesture so browser popup blockers allow the new tab.
    const pendingTab = window.open('', '_blank')
    if (pendingTab) {
      try {
        pendingTab.document.title = fileName
      } catch {
        // Ignore cross-origin or restricted about:blank document access.
      }
    }
    try {
      const { blob } = await readFileChunksToBlob(source, mimeType)
      const blobUrl = retainPreviewBlobUrl(blob)
      openBlobInNewBrowserTab(blobUrl, pendingTab)
    } catch (error) {
      if (pendingTab && !pendingTab.closed) {
        pendingTab.close()
      }
      toast.error(extractIpcErrorMessage(error, `无法在浏览器新标签页打开「${fileName}」`))
    }
    return
  }

  try {
    const xtOpen = window.api.xtFileActions?.openFileInDefaultBrowser
    if (isClientLocalRuntimeFile(source)) {
      if (xtOpen) {
        const result = await xtOpen({
          kind: 'local-path',
          filePath: source.filePath,
          fileName,
          mimeType
        })
        if (result.ok) {
          return
        }
      }
      if (/\.html?$/i.test(source.filePath)) {
        const opened = await window.api.shell.openFilePath(source.filePath, LOCAL_EXECUTION_HOST_ID)
        if (opened) {
          return
        }
      }
      throw new Error('桌面端默认浏览器打开服务不可用，请重新构建桌面端后重试。')
    }

    if (!xtOpen) {
      throw new Error('桌面端默认浏览器打开服务不可用，请重新构建桌面端后重试。')
    }
    const { bytes } = await readFileChunksToBlob(source, mimeType)
    const result = await xtOpen({
      kind: 'bytes',
      contentBase64: encodeBytesToBase64(bytes),
      fileName,
      mimeType
    })
    if (!result.ok) {
      throw new Error('无法调用系统默认浏览器打开文件。')
    }
  } catch (error) {
    toast.error(extractIpcErrorMessage(error, `无法在默认浏览器中打开「${fileName}」`))
  }
}

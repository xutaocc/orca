import { toast } from 'sonner'
import { isPairedWebClientWindow } from '@/app-shell/chrome/desktop-window-chrome'
import { showDownloadedFileToast } from '@/lib/files/download/downloaded-file-toast'
import { basename } from '@/lib/path'
import { extractIpcErrorMessage } from '@/runtime/errors/ipc-error'
import {
  downloadRuntimeFileToClient,
  isClientLocalRuntimeFile
} from '@/runtime/files/reads/runtime-file-default-app-open'
import { streamDownloadedFile } from '@/runtime/files/reads/runtime-remote-file-download'
import type { RuntimeFileReadArgs } from '@/runtime/files/runtime-file-client-types'

const LOCAL_COPY_CHUNK_BYTES = 512 * 1024

export async function downloadXtFileToLocal(source: RuntimeFileReadArgs): Promise<void> {
  const fileName = basename(source.filePath) || source.filePath
  try {
    if (!isPairedWebClientWindow() && isClientLocalRuntimeFile(source)) {
      const result = await streamDownloadedFile(fileName, (offset) =>
        window.api.fs.readFileChunk({
          filePath: source.filePath,
          offset,
          length: LOCAL_COPY_CHUNK_BYTES
        })
      )
      if (!result.canceled) {
        showDownloadedFileToast(result.destinationPath)
      }
      return
    }

    const result = await downloadRuntimeFileToClient(source)
    if (!result) {
      toast.error(`无法下载「${fileName}」`)
      return
    }
    if (!result.canceled) {
      showDownloadedFileToast(result.destinationPath)
    }
  } catch (error) {
    toast.error(extractIpcErrorMessage(error, `下载「${fileName}」失败`))
  }
}

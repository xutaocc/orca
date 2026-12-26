import type { LinkAction } from '@/components/link-actions/link-action-request'
import type {
  RuntimeFileOperationArgs,
  RuntimeFileReadArgs
} from '@/runtime/files/runtime-file-client-types'
import { getRelativePathInsideWorktree } from '@/runtime/files/runtime-file-routing'
import { downloadXtFileToLocal } from './xt-download-file'
import { openXtFileInBrowserNewTab } from './xt-open-file-in-browser'

function buildReadArgs(
  fileContext: RuntimeFileOperationArgs,
  filePath: string
): RuntimeFileReadArgs {
  return {
    target: fileContext.target,
    filePath,
    relativePath: getRelativePathInsideWorktree(fileContext.worktreePath, filePath) ?? filePath,
    worktreeId: fileContext.worktreeId ?? undefined,
    connectionId: fileContext.connectionId,
    expectedExternalSshTargetId: fileContext.expectedExternalSshTargetId,
    expectedEnvironmentPairingRevision: fileContext.expectedEnvironmentPairingRevision
  }
}

/** Extra file-link menu actions for both HTTP Web and Desktop clients: open in new browser tab & download locally. */
export function buildXtFileLinkExtraActions(args: {
  fileContext: RuntimeFileOperationArgs & { sourceHostResolved: boolean }
  filePath: string
  isFolder: boolean
  isWorktreeRoot: boolean
}): LinkAction[] {
  if (args.isFolder || args.isWorktreeRoot || !args.fileContext.sourceHostResolved) {
    return []
  }
  const source = buildReadArgs(args.fileContext, args.filePath)
  return [
    {
      external: true,
      label: '用浏览器新标签页打开',
      run: () => void openXtFileInBrowserNewTab(source)
    },
    {
      label: '下载到本地',
      run: () => void downloadXtFileToLocal(source)
    }
  ]
}

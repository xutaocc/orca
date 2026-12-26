import { useEffect } from 'react'
import { toast } from 'sonner'
import { useConfirmationDialog } from '@/components/dismiss/confirmation/confirmation-dialog-context'
import { appStoreActions } from '@/store/actions'
import {
  exitXtBulkClose,
  getOrderedClosableTabIds,
  invertXtBulkCloseTabs,
  isTabWorkingInSidebar,
  selectAllNonWorkingXtBulkCloseTabs,
  useXtBulkCloseSnapshot
} from './xt-sidebar-bulk-close-store'

export function XtSidebarBulkCloseToolbar({
  worktreeId
}: {
  worktreeId: string
}): React.JSX.Element | null {
  const snapshot = useXtBulkCloseSnapshot()
  const confirm = useConfirmationDialog()
  const isToolbarHost = snapshot.primaryWorktreeId === worktreeId

  useEffect(() => {
    if (!isToolbarHost) {
      return
    }
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        exitXtBulkClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isToolbarHost])

  if (!isToolbarHost) {
    return null
  }

  const orderedIds = getOrderedClosableTabIds(snapshot.activeWorktreeIds)
  const validSelectedIds = orderedIds.filter((id) => snapshot.selectedTabIds.has(id))
  const selectedCount = validSelectedIds.length

  const handleCloseSelected = async (): Promise<void> => {
    if (selectedCount === 0) {
      return
    }
    let workingCount = 0
    for (const id of validSelectedIds) {
      for (const wtId of snapshot.activeWorktreeIds) {
        if (isTabWorkingInSidebar(wtId, id)) {
          workingCount += 1
          break
        }
      }
    }

    if (workingCount > 0) {
      const confirmed = await confirm({
        title: '确认关闭正在运行的会话？',
        description: `已选 ${selectedCount} 个会话中包含 ${workingCount} 个正在执行中的会话，关闭后将中断其当前运行（历史记录仍保留在 AI Vault）。`,
        confirmLabel: `确认关闭 (${selectedCount})`,
        cancelLabel: '取消',
        confirmVariant: 'destructive'
      })
      if (!confirmed) {
        return
      }
    }

    appStoreActions.closeUnifiedTabs(validSelectedIds)
    exitXtBulkClose()
    toast.success(`已关闭 ${selectedCount} 个会话`)
  }

  return (
    <div
      className="mb-1 flex flex-wrap items-center justify-between gap-1 rounded-md border border-border bg-muted/70 px-1.5 py-1 text-[11px]"
      onClick={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={selectAllNonWorkingXtBulkCloseTabs}
          className="rounded px-1.5 py-0.5 text-foreground/85 transition-colors hover:bg-background"
          title="全选（默认跳过正在执行中的会话）"
        >
          全选
        </button>
        <button
          type="button"
          onClick={invertXtBulkCloseTabs}
          className="rounded px-1.5 py-0.5 text-foreground/85 transition-colors hover:bg-background"
        >
          反选
        </button>
      </div>
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={selectedCount === 0}
          onClick={() => void handleCloseSelected()}
          className="rounded bg-destructive px-1.5 py-0.5 font-medium text-destructive-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
        >
          关闭已选 ({selectedCount})
        </button>
        <button
          type="button"
          onClick={exitXtBulkClose}
          className="rounded px-1.5 py-0.5 text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
        >
          取消
        </button>
      </div>
    </div>
  )
}

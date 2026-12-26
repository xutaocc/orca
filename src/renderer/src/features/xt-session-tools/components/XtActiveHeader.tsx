import { Loader2, Pencil, RefreshCw, Settings, Sparkles, TrendingUp } from 'lucide-react'
import type { XtQuickActionMode } from '../hooks/use-xt-quick-actions'
import { formatXtWorkspaceScopeLabel } from '../model/xt-session-ranking'
import type { XtSessionItem } from '../model/xt-session-target'

type XtActiveHeaderProps = {
  activeSession: XtSessionItem | null
  runningMode: XtQuickActionMode | null
  settingsOpen: boolean
  onRunAction: (mode: XtQuickActionMode) => void
  onToggleSettings: () => void
  onRefresh: () => void
  onFocusActive: () => void
}

function statusLabel(status: XtSessionItem['status']): string {
  if (status === 'working') {
    return '执行中'
  }
  if (status === 'waiting' || status === 'blocked') {
    return '待处理'
  }
  if (status === 'done') {
    return '已完成'
  }
  return '当前会话'
}

export function XtActiveHeader({
  activeSession,
  runningMode,
  settingsOpen,
  onRunAction,
  onToggleSettings,
  onRefresh,
  onFocusActive
}: XtActiveHeaderProps): React.JSX.Element {
  const busy = runningMode !== null
  const activeScopeLabel = activeSession
    ? formatXtWorkspaceScopeLabel({
        isRemote: activeSession.isRemote,
        hostLabel: activeSession.hostLabel,
        label: activeSession.workspaceLabel
      })
    : null

  return (
    <div className="flex flex-col gap-2">
      <div className="xt-header-card flex items-start justify-between gap-2 rounded-lg border border-border bg-muted/40 px-2.5 py-2">
        <button
          type="button"
          className="min-w-0 flex-1 text-left"
          onClick={onFocusActive}
          title={
            activeSession && activeScopeLabel
              ? `${activeScopeLabel} · ${activeSession.title}`
              : undefined
          }
        >
          <div className="flex items-center gap-1.5 text-2xs text-muted-foreground">
            <span className="font-medium text-foreground">
              {activeSession ? statusLabel(activeSession.status) : '未选中会话'}
            </span>
            {activeSession?.hasBackgroundTask ? (
              <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium leading-none text-muted-foreground">
                后台
              </span>
            ) : null}
            {activeSession?.forkBadge ? (
              <span className="shrink-0 rounded bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-violet-600 dark:text-violet-400">
                {activeSession.forkBadge}
              </span>
            ) : null}
            {activeScopeLabel ? (
              <>
                <span>·</span>
                <span className="truncate">{activeScopeLabel}</span>
              </>
            ) : null}
          </div>
          <div className="mt-0.5 truncate text-xs font-semibold text-foreground">
            {activeSession
              ? `${activeSession.title} · ${activeSession.shortId}`
              : '请在左侧选择或点击下方会话'}
          </div>
        </button>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            className={`rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground ${
              settingsOpen ? 'bg-muted text-foreground' : ''
            }`}
            onClick={onToggleSettings}
            aria-label="XT 设置"
            title="XT 设置"
          >
            <Settings className="size-3.5" />
          </button>
          <button
            type="button"
            className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            onClick={onRefresh}
            aria-label="刷新会话状态"
            title="刷新会话状态"
          >
            <RefreshCw className="size-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          disabled={busy}
          data-active={runningMode === 'polish' ? 'true' : undefined}
          className={`xt-action-btn flex items-center justify-center gap-1 rounded-md border px-2 py-1.5 text-xs font-medium transition-colors disabled:opacity-60 ${
            runningMode === 'polish'
              ? 'border-primary bg-primary text-primary-foreground'
              : 'border-border bg-primary/90 text-primary-foreground hover:bg-primary'
          }`}
          onClick={() => onRunAction('polish')}
          title="读取当前聊天输入框内容，结合当前会话上下文优化并在弹窗中展示"
        >
          {runningMode === 'polish' ? (
            <Loader2 className="size-3.5 shrink-0 animate-spin" />
          ) : (
            <Sparkles className="size-3.5 shrink-0" />
          )}
          <span className="truncate">{runningMode === 'polish' ? '优化中…' : '优化提示词'}</span>
        </button>
        <button
          type="button"
          disabled={busy}
          data-active={runningMode === 'suggest' ? 'true' : undefined}
          className={`xt-action-btn flex items-center justify-center gap-1 rounded-md border px-2 py-1.5 text-xs font-medium transition-colors disabled:opacity-60 ${
            runningMode === 'suggest'
              ? 'border-primary bg-primary text-primary-foreground'
              : 'border-border bg-primary/90 text-primary-foreground hover:bg-primary'
          }`}
          onClick={() => onRunAction('suggest')}
          title="结合当前激活会话上下文生成下一步建议并在弹窗中展示"
        >
          {runningMode === 'suggest' ? (
            <Loader2 className="size-3.5 shrink-0 animate-spin" />
          ) : (
            <TrendingUp className="size-3.5 shrink-0" />
          )}
          <span className="truncate">{runningMode === 'suggest' ? '生成中…' : '建议下一步'}</span>
        </button>
        <button
          type="button"
          disabled={busy}
          data-active={runningMode === 'rename' ? 'true' : undefined}
          className={`xt-action-btn flex items-center justify-center gap-1 rounded-md border px-2 py-1.5 text-xs font-medium transition-colors disabled:opacity-60 ${
            runningMode === 'rename'
              ? 'border-primary bg-primary text-primary-foreground'
              : 'border-border bg-primary/90 text-primary-foreground hover:bg-primary'
          }`}
          onClick={() => onRunAction('rename')}
          title="使用当前会话模型最低思考档位自动生成标题并直接重命名"
        >
          {runningMode === 'rename' ? (
            <Loader2 className="size-3.5 shrink-0 animate-spin" />
          ) : (
            <Pencil className="size-3.5 shrink-0" />
          )}
          <span className="truncate">{runningMode === 'rename' ? '命名中…' : '重命名'}</span>
        </button>
      </div>
    </div>
  )
}

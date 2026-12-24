import { Pencil, RefreshCw, Settings, Sparkles, TrendingUp } from 'lucide-react'
import type { XtSessionItem } from '../model/xt-session-target'

export type XtActiveToolMode = 'none' | 'polish' | 'suggest' | 'rename'

type XtActiveHeaderProps = {
  activeSession: XtSessionItem | null
  activeTool: XtActiveToolMode
  settingsOpen: boolean
  onSelectTool: (tool: XtActiveToolMode) => void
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
  activeTool,
  settingsOpen,
  onSelectTool,
  onToggleSettings,
  onRefresh,
  onFocusActive
}: XtActiveHeaderProps): React.JSX.Element {
  const toggleTool = (tool: Exclude<XtActiveToolMode, 'none'>): void => {
    onSelectTool(activeTool === tool ? 'none' : tool)
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="xt-header-card flex items-start justify-between gap-2 rounded-lg border border-border bg-muted/40 px-2.5 py-2">
        <button
          type="button"
          className="min-w-0 flex-1 text-left"
          onClick={onFocusActive}
          title={
            activeSession ? `${activeSession.workspaceLabel} · ${activeSession.title}` : undefined
          }
        >
          <div className="flex items-center gap-1.5 text-2xs text-muted-foreground">
            <span className="font-medium text-foreground">
              {activeSession ? statusLabel(activeSession.status) : '未选中会话'}
            </span>
            {activeSession ? (
              <>
                <span>·</span>
                <span className="truncate">{activeSession.workspaceLabel}</span>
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
          <span className="text-2xs font-semibold text-muted-foreground">XT原生</span>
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
          data-active={activeTool === 'polish' ? 'true' : undefined}
          className={`xt-action-btn flex items-center justify-center gap-1 rounded-md border px-2 py-1.5 text-xs font-medium transition-colors ${
            activeTool === 'polish'
              ? 'border-primary bg-primary text-primary-foreground'
              : 'border-border bg-primary/90 text-primary-foreground hover:bg-primary'
          }`}
          onClick={() => toggleTool('polish')}
        >
          <Sparkles className="size-3.5 shrink-0" />
          <span className="truncate">优化提示词</span>
        </button>
        <button
          type="button"
          data-active={activeTool === 'suggest' ? 'true' : undefined}
          className={`xt-action-btn flex items-center justify-center gap-1 rounded-md border px-2 py-1.5 text-xs font-medium transition-colors ${
            activeTool === 'suggest'
              ? 'border-primary bg-primary text-primary-foreground'
              : 'border-border bg-primary/90 text-primary-foreground hover:bg-primary'
          }`}
          onClick={() => toggleTool('suggest')}
        >
          <TrendingUp className="size-3.5 shrink-0" />
          <span className="truncate">建议下一步</span>
        </button>
        <button
          type="button"
          data-active={activeTool === 'rename' ? 'true' : undefined}
          className={`xt-action-btn flex items-center justify-center gap-1 rounded-md border px-2 py-1.5 text-xs font-medium transition-colors ${
            activeTool === 'rename'
              ? 'border-primary bg-primary text-primary-foreground'
              : 'border-border bg-primary/90 text-primary-foreground hover:bg-primary'
          }`}
          onClick={() => toggleTool('rename')}
        >
          <Pencil className="size-3.5 shrink-0" />
          <span className="truncate">重命名</span>
        </button>
      </div>
    </div>
  )
}

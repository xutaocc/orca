import { formatDurationCompact, formatRelativeTime } from '../actions/xt-session-rename'
import type { XtSessionItem } from '../model/xt-session-target'

type XtSessionRowProps = {
  item: XtSessionItem
  rank?: number
  now: number
  showWorkspace?: boolean
  onOpen: (item: XtSessionItem) => void
}

function statusBadge(item: XtSessionItem): { text: string; className: string } | null {
  if (item.status === 'waiting' || item.status === 'blocked') {
    return {
      text: '待处理',
      className: 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
    }
  }
  if (item.status === 'working') {
    return {
      text: '执行中',
      className: 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
    }
  }
  return null
}

export function XtSessionRow({
  item,
  rank,
  now,
  showWorkspace = false,
  onOpen
}: XtSessionRowProps): React.JSX.Element {
  const badge = statusBadge(item)
  const relTime = formatRelativeTime(item.lastVisitedAt ?? item.updatedAt, now)
  const duration = formatDurationCompact(item.durationMs)

  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      className={`group flex w-full items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-left transition-colors ${
        item.isActive
          ? 'border-emerald-500/50 bg-emerald-500/10'
          : 'border-border/80 bg-background hover:bg-muted/60'
      }`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          {item.isActive ? (
            <span className="shrink-0 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
              当前
            </span>
          ) : null}
          {badge ? (
            <span
              className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold leading-none ${badge.className}`}
            >
              {badge.text}
            </span>
          ) : null}
          <span className="truncate text-xs font-medium text-foreground">{item.title}</span>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-2xs text-muted-foreground">
          {showWorkspace ? (
            <span className="truncate font-medium">{item.workspaceLabel}</span>
          ) : null}
          {relTime ? <span>{relTime}</span> : null}
          <span>·</span>
          <span className="font-mono">{item.shortId}</span>
          {duration ? <span>耗时 {duration}</span> : null}
          {!item.tabId ? <span>· 历史</span> : null}
        </div>
      </div>
      {typeof rank === 'number' ? (
        <span
          className={`flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
            item.isActive
              ? 'bg-emerald-600 text-white'
              : 'bg-muted text-muted-foreground group-hover:bg-primary/15 group-hover:text-foreground'
          }`}
        >
          {rank}
        </span>
      ) : null}
    </button>
  )
}

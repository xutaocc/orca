import { formatDurationCompact, formatRelativeTime } from '../actions/xt-session-rename'
import type { XtHistoryMode, XtSessionItem } from '../model/xt-session-target'
import './xt-pulse.css'

type XtSessionRowProps = {
  item: XtSessionItem
  mode: XtHistoryMode
  rank?: number
  now: number
  showWorkspace?: boolean
  grouped?: boolean
  onOpen: (item: XtSessionItem) => void
}

function toneColor(item: XtSessionItem, mode: XtHistoryMode): string {
  if (item.isBot) {
    if (mode === 'done') {
      return '#04786d'
    }
    if (mode === 'operation') {
      return '#b32960'
    }
    return '#ae490e'
  }
  if (item.isRemote) {
    if (mode === 'done') {
      return '#4c50c8'
    }
    if (mode === 'operation') {
      return '#006d77'
    }
    return '#a12c78'
  }
  if (mode === 'done') {
    return '#15803d'
  }
  if (mode === 'operation') {
    return '#4f46e5'
  }
  return '#1866bd'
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
  mode,
  rank,
  now,
  showWorkspace = false,
  grouped = false,
  onOpen
}: XtSessionRowProps): React.JSX.Element {
  const badge = statusBadge(item)
  const relTime = formatRelativeTime(item.lastVisitedAt ?? item.updatedAt, now)
  const duration = formatDurationCompact(item.durationMs)
  const displayRank = rank ?? item.rank
  const tone = toneColor(item, mode)
  const percent = item.percent ?? null
  const strength = item.strength ?? 1

  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      className={`group block w-full overflow-hidden text-left transition-colors ${
        grouped ? 'border-b border-border/80 last:border-b-0' : 'rounded-md border border-border/80'
      } ${
        item.isActive
          ? 'bg-emerald-500/15 shadow-[inset_4px_0_0_#10b981]'
          : 'bg-background hover:bg-muted/50'
      }`}
    >
      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5">
        {item.status === 'working' ? (
          <span className="xt-working-pulse" aria-hidden="true" />
        ) : item.status === 'waiting' || item.status === 'blocked' ? (
          <span
            className="flex size-4 shrink-0 items-center justify-center text-xs font-bold text-amber-500"
            aria-hidden="true"
          >
            !
          </span>
        ) : null}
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
            <span
              className={`truncate text-xs ${
                item.isActive
                  ? 'font-bold text-emerald-700 dark:text-emerald-300'
                  : 'font-medium text-foreground'
              }`}
            >
              {item.title}
            </span>
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 truncate text-2xs text-muted-foreground">
            {showWorkspace ? (
              <span className="truncate font-medium">{item.workspaceLabel}</span>
            ) : null}
            {relTime ? <span className="shrink-0">{relTime}</span> : null}
            <span className="shrink-0">·</span>
            <span className="shrink-0 font-mono">{item.shortId}</span>
            {duration ? <span className="shrink-0 text-foreground/80">耗时 {duration}</span> : null}
            {!item.tabId ? <span className="shrink-0">· 历史</span> : null}
          </div>
        </div>
        {typeof displayRank === 'number' ? (
          <span
            style={
              displayRank === 1
                ? { backgroundColor: tone, color: '#ffffff', boxShadow: `0 0 0 2px ${tone}26` }
                : displayRank <= 3
                  ? {
                      color: tone,
                      backgroundColor: `${tone}1a`,
                      boxShadow: `inset 0 0 0 1px ${tone}66`
                    }
                  : { color: tone, backgroundColor: `${tone}18` }
            }
            className="flex size-[23px] shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums"
          >
            {displayRank}
          </span>
        ) : null}
      </div>
      {percent !== null ? (
        <div className="h-[3px] w-full bg-muted/40">
          <div
            className="h-full transition-[width] duration-200"
            style={{ width: `${percent}%`, backgroundColor: tone, opacity: strength }}
          />
        </div>
      ) : null}
    </button>
  )
}

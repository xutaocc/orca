import { formatDurationCompact, formatRelativeTime } from '../actions/xt-session-rename'
import { formatXtWorkspaceScopeLabel } from '../model/xt-session-ranking'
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

function toneVar(item: XtSessionItem, mode: XtHistoryMode): string {
  const category = item.isBot ? 'bot' : item.isRemote ? 'remote' : 'local'
  return `var(--xt-tone-${category}-${mode})`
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
  if (item.hasBackgroundTask) {
    return {
      text: '后台',
      className: 'bg-muted text-muted-foreground'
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
  const tone = toneVar(item, mode)
  const percent = item.percent ?? null
  const strength = item.strength ?? 1

  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      data-active={item.isActive ? 'true' : undefined}
      style={{ '--xt-tone': tone } as React.CSSProperties}
      className={`xt-row group block w-full overflow-hidden text-left transition-colors ${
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
              <span className="xt-badge-current shrink-0 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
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
            {item.forkBadge ? (
              <span className="shrink-0 rounded bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-violet-600 dark:text-violet-400">
                {item.forkBadge}
              </span>
            ) : null}
            <span
              className={`xt-row-title truncate text-xs ${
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
              <span className="truncate font-medium">
                {formatXtWorkspaceScopeLabel({
                  isRemote: item.isRemote,
                  hostLabel: item.hostLabel,
                  label: item.workspaceLabel
                })}
              </span>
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
            className={`flex size-[23px] shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
              displayRank === 1 ? 'xt-rank-1' : displayRank <= 3 ? 'xt-rank-top' : 'xt-rank-rest'
            }`}
          >
            {displayRank}
          </span>
        ) : null}
      </div>
      {percent !== null ? (
        <div className="xt-track h-[3px] w-full bg-muted/40">
          <div
            className="h-full transition-[width] duration-200"
            style={{ width: `${percent}%`, backgroundColor: 'var(--xt-tone)', opacity: strength }}
          />
        </div>
      ) : null}
    </button>
  )
}

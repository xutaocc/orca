import { Check, Clock, TrendingUp } from 'lucide-react'
import type { XtHistoryMode, XtSettings } from '../model/xt-session-target'
import { XT_LIMIT_OPTIONS } from '../settings/xt-settings-storage'

type XtModeControlsProps = {
  settings: XtSettings
  shownCount: number
  onChangeMode: (mode: XtHistoryMode) => void
  onChangeLimit: (limit: number) => void
  onClearVisitHistory: () => void
}

const MODES: readonly { id: XtHistoryMode; label: string; icon: 'done' | 'operation' | 'visit' }[] =
  [
    { id: 'done', label: '最近完成', icon: 'done' },
    { id: 'operation', label: '最近操作', icon: 'operation' },
    { id: 'visit', label: '最近访问', icon: 'visit' }
  ]

export function XtModeControls({
  settings,
  shownCount,
  onChangeMode,
  onChangeLimit,
  onClearVisitHistory
}: XtModeControlsProps): React.JSX.Element {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <div className="flex flex-wrap items-center gap-1">
          {MODES.map((entry) => {
            const selected = settings.mode === entry.id
            return (
              <button
                key={entry.id}
                type="button"
                data-selected={selected ? 'true' : undefined}
                onClick={() => onChangeMode(entry.id)}
                className={`xt-pill flex items-center gap-1 rounded-md border px-1.5 py-1 text-2xs font-medium transition-colors ${
                  selected
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground'
                }`}
              >
                {entry.icon === 'done' ? <Check className="size-3" /> : null}
                {entry.icon === 'operation' ? <TrendingUp className="size-3" /> : null}
                {entry.icon === 'visit' ? <Clock className="size-3" /> : null}
                <span>{entry.label}</span>
              </button>
            )
          })}
        </div>
        <span className="ml-auto shrink-0 text-2xs tabular-nums text-muted-foreground">
          {shownCount} / {settings.limit}
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-2xs text-muted-foreground">数量</span>
          {XT_LIMIT_OPTIONS.map((count) => {
            const selected = settings.limit === count
            return (
              <button
                key={count}
                type="button"
                data-selected={selected ? 'true' : undefined}
                onClick={() => onChangeLimit(count)}
                className={`xt-pill min-w-5 rounded border px-1 py-0.5 text-2xs font-medium transition-colors ${
                  selected
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground'
                }`}
              >
                {count}
              </button>
            )
          })}
        </div>
        {settings.mode === 'visit' ? (
          <button
            type="button"
            onClick={onClearVisitHistory}
            className="ml-auto shrink-0 text-2xs text-muted-foreground transition-colors hover:text-foreground"
          >
            清空
          </button>
        ) : null}
      </div>
    </div>
  )
}

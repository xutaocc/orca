import { useEffect, useRef } from 'react'
import { Copy, X } from 'lucide-react'
import type { XtQuickActionPopup } from '../hooks/use-xt-quick-actions'

type XtResultPopoverProps = {
  popup: XtQuickActionPopup
  onChangeText: (text: string) => void
  onClose: () => void
  onCopyAndClose: () => void
}

export function XtResultPopover({
  popup,
  onChangeText,
  onClose,
  onCopyAndClose
}: XtResultPopoverProps): React.JSX.Element {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)

  useEffect(() => {
    const el = textareaRef.current
    if (!el) {
      return
    }
    el.focus()
    el.setSelectionRange(el.value.length, el.value.length)
  }, [popup.mode, popup.createdAt])

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label={popup.title}
      data-xt-result-popover
      className="xt-drawer absolute inset-x-3 top-3 z-30 flex flex-col gap-2 rounded-lg border border-border bg-background/95 p-3 shadow-lg backdrop-blur-sm"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold text-foreground">{popup.title}</div>
          {popup.meta ? (
            <div className="mt-0.5 truncate text-2xs text-muted-foreground" title={popup.meta}>
              {popup.meta}
            </div>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          title="关闭"
          className="shrink-0 rounded p-0.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="size-3.5" />
        </button>
      </div>

      <textarea
        ref={textareaRef}
        value={popup.text}
        onChange={(event) => onChangeText(event.target.value)}
        rows={7}
        className="scrollbar-sleek min-h-[120px] max-h-[260px] w-full resize-y rounded-md border border-border bg-muted/30 p-2 text-xs leading-relaxed text-foreground focus:border-primary focus:outline-none"
      />

      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted"
        >
          关闭
        </button>
        <button
          type="button"
          onClick={onCopyAndClose}
          className="flex items-center gap-1 rounded-md border border-primary bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90"
        >
          <Copy className="size-3 shrink-0" />
          <span>复制并关闭</span>
        </button>
      </div>
    </div>
  )
}

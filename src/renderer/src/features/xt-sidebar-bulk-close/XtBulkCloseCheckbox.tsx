import { Check } from 'lucide-react'
import { cn } from '@/lib/class-names'

export function XtBulkCloseCheckbox({ checked }: { checked: boolean }): React.JSX.Element {
  return (
    <span
      role="checkbox"
      aria-checked={checked}
      className={cn(
        'inline-flex size-3.5 shrink-0 items-center justify-center rounded-[3px] border transition-colors',
        checked
          ? 'border-primary bg-primary text-primary-foreground'
          : 'border-muted-foreground/50 bg-background/80'
      )}
    >
      {checked ? <Check className="size-2.5 stroke-[3]" /> : null}
    </span>
  )
}

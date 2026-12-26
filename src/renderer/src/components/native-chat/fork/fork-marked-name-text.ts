import type { Translate } from '@/i18n/use-translate'
import {
  FORK_MARKED_NAME_SLOTS,
  forkMarkedNameParts
} from '../../../../../shared/agent-session/conversation-naming/agent-session-fork-name-order'

export function formatForkMarkWithIndex(mark: string, forkIndex?: number | null): string {
  if (typeof forkIndex !== 'number' || forkIndex <= 0) {
    return mark
  }
  const dotIndex = mark.indexOf('·')
  if (dotIndex !== -1) {
    const prefix = mark.slice(0, dotIndex).trimEnd()
    return `${prefix}${forkIndex} ${mark.slice(dotIndex)}`
  }
  return `${mark}${forkIndex}`
}

/** "Fork · <name>" as plain text in the locale's order, for titles and other text-only places. */
export function forkMarkedNameText(t: Translate, name: string, forkIndex?: number | null): string {
  const mark = formatForkMarkWithIndex(t('components.native-chat.fork.mark', 'Fork ·'), forkIndex)
  return forkMarkedNameParts(
    t('components.native-chat.fork.markedName', '{{mark}} {{name}}', {
      ...FORK_MARKED_NAME_SLOTS,
      interpolation: { escapeValue: false }
    })
  )
    .map((part) => (part.kind === 'mark' ? mark : part.kind === 'name' ? name : part.text))
    .join('')
}

/** A fork tab's hover-card line naming its source, marked when the source is itself a fork;
 *  `source` is undefined when the host has said nothing of that chat. */
export function forkSourceTooltipText(
  t: Translate,
  source: { name: string | null; forked: boolean } | undefined,
  unnamedLabel: string
): string {
  if (!source) {
    return t('components.native-chat.fork.unknownSourceTooltip', 'Fork of another chat')
  }
  const name = source.name ?? unnamedLabel
  return t('components.native-chat.fork.sourceTooltip', 'Fork of {{name}}', {
    name: source.forked ? forkMarkedNameText(t, name) : name,
    interpolation: { escapeValue: false }
  })
}

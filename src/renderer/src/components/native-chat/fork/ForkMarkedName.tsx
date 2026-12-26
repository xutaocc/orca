import { GitFork } from 'lucide-react'
import { Fragment } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import {
  FORK_MARKED_NAME_SLOTS,
  forkMarkedNameParts
} from '../../../../../shared/agent-session/conversation-naming/agent-session-fork-name-order'
import { formatForkMarkWithIndex } from './fork-marked-name-text'

/** A forked chat's name with its "Fork ·" mark (the fork icon when `iconMark`), in the locale's order;
 *  screen readers hear "Fork: <name>". */
export function ForkMarkedName({
  name,
  iconMark = false,
  forkIndex
}: {
  name: string
  iconMark?: boolean
  forkIndex?: number | null
}): React.JSX.Element {
  const t = useTranslate()
  const parts = forkMarkedNameParts(
    t('components.native-chat.fork.markedName', '{{mark}} {{name}}', {
      ...FORK_MARKED_NAME_SLOTS,
      interpolation: { escapeValue: false }
    })
  )
  return (
    <>
      <span className="sr-only">
        {t('components.native-chat.fork.accessibleName', 'Fork: {{name}}', {
          name,
          interpolation: { escapeValue: false }
        })}
      </span>
      <span aria-hidden>
        {parts.map((part) => (
          <Fragment key={part.key}>
            {part.kind === 'mark' ? (
              <span className="font-normal text-muted-foreground">
                {iconMark ? (
                  <GitFork className="size-3.5 align-[-3px] inline-block" />
                ) : (
                  formatForkMarkWithIndex(
                    t('components.native-chat.fork.mark', 'Fork ·'),
                    forkIndex
                  )
                )}
              </span>
            ) : part.kind === 'name' ? (
              <bdi>{name}</bdi>
            ) : (
              part.text
            )}
          </Fragment>
        ))}
      </span>
    </>
  )
}

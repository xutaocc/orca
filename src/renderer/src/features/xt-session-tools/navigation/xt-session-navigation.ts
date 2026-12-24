import { activateStructuredAgentSessionById } from '@/lib/agent-session/structured-agent-session-tab-activation'
import type { XtSessionTarget } from '../model/xt-session-target'

export type XtNavigationResult =
  | { opened: true }
  | { opened: false; reason: 'tab_not_found' | 'unsupported_host' }

export function openXtSession(target: XtSessionTarget): XtNavigationResult {
  if (!target.sessionId || !target.workspaceId) {
    return { opened: false, reason: 'tab_not_found' }
  }
  if (target.hostId && target.hostId !== 'local') {
    return { opened: false, reason: 'unsupported_host' }
  }
  return activateStructuredAgentSessionById({
    worktreeId: target.workspaceId,
    sessionId: target.sessionId
  })
    ? { opened: true }
    : { opened: false, reason: 'tab_not_found' }
}

import type { AgentStatusEntry } from '../../../../../shared/agent-status/contracts/agent-status-types'
import type { XtSessionStatus } from './xt-session-target'

export function isMonitoringOnlyBackgroundTask(entry: AgentStatusEntry | undefined): boolean {
  return Boolean(
    entry &&
    entry.state === 'working' &&
    entry.workingMode === 'monitoring' &&
    entry.mainAgent?.state !== 'working'
  )
}

export function mapXtSessionStatus(entry: AgentStatusEntry | undefined): XtSessionStatus {
  if (!entry) {
    return 'idle'
  }
  if (isMonitoringOnlyBackgroundTask(entry)) {
    return 'done'
  }
  return entry.state
}

export function resolveXtCompletedAt(
  entry: AgentStatusEntry | undefined,
  status: XtSessionStatus
): number | null {
  if (status !== 'done' || !entry) {
    return null
  }
  if (isMonitoringOnlyBackgroundTask(entry)) {
    return entry.mainAgent?.stateStartedAt ?? entry.turnEndedAt ?? entry.updatedAt ?? null
  }
  return entry.turnEndedAt ?? entry.updatedAt ?? null
}

export function computeXtDurationMs(
  entry: AgentStatusEntry | undefined,
  status: XtSessionStatus,
  now: number
): number | null {
  if (!entry) {
    return null
  }
  const start = entry.turnStartedAt ?? entry.stateStartedAt
  if (!Number.isFinite(start) || start <= 0) {
    return null
  }
  if (status === 'working') {
    return Math.max(0, now - start)
  }
  if (status === 'done') {
    const end = isMonitoringOnlyBackgroundTask(entry)
      ? (entry.mainAgent?.stateStartedAt ?? entry.turnEndedAt)
      : entry.turnEndedAt
    if (end && end >= start) {
      return end - start
    }
  }
  return null
}

import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'

export type XtRecentSession = {
  id: string
  workspaceId: string
  title: string
  workspaceLabel?: string
  hostId?: ExecutionHostId
  botId?: string
  visitedAt: number
}

const STORAGE_KEY = 'xt-session-tools.recent.v1'
const MAX_ENTRIES = 80
const listeners = new Set<() => void>()
let cachedSnapshot: XtRecentSession[] | null = null

function notifyListeners(): void {
  for (const listener of listeners) {
    listener()
  }
}

function writeSnapshot(next: XtRecentSession[]): XtRecentSession[] {
  cachedSnapshot = next
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Ignore storage quota errors.
  }
  notifyListeners()
  return next
}

export function readXtRecentSessions(): XtRecentSession[] {
  if (cachedSnapshot) {
    return cachedSnapshot
  }
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    cachedSnapshot = Array.isArray(value)
      ? value.filter(
          (entry): entry is XtRecentSession =>
            !!entry &&
            typeof entry.id === 'string' &&
            typeof entry.workspaceId === 'string' &&
            typeof entry.title === 'string' &&
            Number.isFinite(entry.visitedAt)
        )
      : []
    return cachedSnapshot
  } catch {
    cachedSnapshot = []
    return cachedSnapshot
  }
}

export function rememberXtSession(session: Omit<XtRecentSession, 'visitedAt'>): XtRecentSession[] {
  const current = readXtRecentSessions()
  const existing = current[0]
  // Avoid redundant writes when the same session is already at the top with the same title.
  if (
    existing &&
    existing.id === session.id &&
    existing.workspaceId === session.workspaceId &&
    existing.title === session.title &&
    Date.now() - existing.visitedAt < 1500
  ) {
    return current
  }
  const next = [
    { ...session, visitedAt: Date.now() },
    ...current.filter(
      (entry) => !(entry.id === session.id && entry.workspaceId === session.workspaceId)
    )
  ].slice(0, MAX_ENTRIES)
  return writeSnapshot(next)
}

export function clearXtRecentSessions(): XtRecentSession[] {
  return writeSnapshot([])
}

export function subscribeXtRecentSessions(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export type XtRecentSession = {
  id: string
  workspaceId: string
  title: string
  visitedAt: number
}

const STORAGE_KEY = 'xt-session-tools.recent.v1'

export function readXtRecentSessions(): XtRecentSession[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(value)
      ? value.filter(
          (entry): entry is XtRecentSession =>
            !!entry &&
            typeof entry.id === 'string' &&
            typeof entry.workspaceId === 'string' &&
            typeof entry.title === 'string' &&
            Number.isFinite(entry.visitedAt)
        )
      : []
  } catch {
    return []
  }
}

export function rememberXtSession(session: Omit<XtRecentSession, 'visitedAt'>): XtRecentSession[] {
  const next = [
    { ...session, visitedAt: Date.now() },
    ...readXtRecentSessions().filter(
      (entry) => !(entry.id === session.id && entry.workspaceId === session.workspaceId)
    )
  ].slice(0, 50)
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  return next
}

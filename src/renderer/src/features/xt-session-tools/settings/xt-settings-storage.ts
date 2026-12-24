import type {
  XtContextMode,
  XtHistoryMode,
  XtPolishStyle,
  XtSettings
} from '../model/xt-session-target'

const STORAGE_KEY = 'xt-session-tools.settings.v1'

export const XT_LIMIT_OPTIONS = [2, 3, 5, 8, 10, 15, 20] as const

export const DEFAULT_XT_SETTINGS: XtSettings = {
  limit: 8,
  mode: 'visit',
  includeBots: true,
  includeRemote: true,
  polishStyle: 'concise',
  contextMode: 'recent_3'
}

const listeners = new Set<() => void>()
let cachedSnapshot: XtSettings | null = null

function isHistoryMode(value: unknown): value is XtHistoryMode {
  return value === 'done' || value === 'operation' || value === 'visit'
}

function isPolishStyle(value: unknown): value is XtPolishStyle {
  return value === 'concise' || value === 'structured'
}

function isContextMode(value: unknown): value is XtContextMode {
  return value === 'off' || value === 'recent_1' || value === 'recent_3' || value === 'recent_5'
}

function parseSettings(raw: string | null): XtSettings {
  if (!raw) {
    return DEFAULT_XT_SETTINGS
  }
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') {
      return DEFAULT_XT_SETTINGS
    }
    const record = parsed as Record<string, unknown>
    const limit =
      typeof record.limit === 'number' && Number.isFinite(record.limit) && record.limit >= 1
        ? Math.min(50, Math.round(record.limit))
        : DEFAULT_XT_SETTINGS.limit
    return {
      limit,
      mode: isHistoryMode(record.mode) ? record.mode : DEFAULT_XT_SETTINGS.mode,
      includeBots:
        typeof record.includeBots === 'boolean'
          ? record.includeBots
          : DEFAULT_XT_SETTINGS.includeBots,
      includeRemote:
        typeof record.includeRemote === 'boolean'
          ? record.includeRemote
          : DEFAULT_XT_SETTINGS.includeRemote,
      polishStyle: isPolishStyle(record.polishStyle)
        ? record.polishStyle
        : DEFAULT_XT_SETTINGS.polishStyle,
      contextMode: isContextMode(record.contextMode)
        ? record.contextMode
        : DEFAULT_XT_SETTINGS.contextMode
    }
  } catch {
    return DEFAULT_XT_SETTINGS
  }
}

export function readXtSettings(): XtSettings {
  if (cachedSnapshot) {
    return cachedSnapshot
  }
  cachedSnapshot = parseSettings(localStorage.getItem(STORAGE_KEY))
  return cachedSnapshot
}

export function updateXtSettings(patch: Partial<XtSettings>): XtSettings {
  const next: XtSettings = { ...readXtSettings(), ...patch }
  cachedSnapshot = next
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Ignore storage quota errors.
  }
  for (const listener of listeners) {
    listener()
  }
  return next
}

export function subscribeXtSettings(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

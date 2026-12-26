import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import type { XtContextMode } from '../../../../../shared/xt-session-tools/xt-prompt-generation-types'

export type { XtContextMode }

export type XtSessionTarget = {
  sessionId: string
  workspaceId: string
  tabId?: string
  hostId?: ExecutionHostId
  botId?: string
  title?: string
  workspaceLabel?: string
}

export type XtSessionStatus = 'working' | 'waiting' | 'blocked' | 'done' | 'idle'

export type XtHistoryMode = 'done' | 'operation' | 'visit'

export type XtPolishStyle = 'concise' | 'structured'

export type XtSettings = {
  limit: number
  mode: XtHistoryMode
  includeBots: boolean
  includeRemote: boolean
  polishStyle: XtPolishStyle
  contextMode: XtContextMode
}

export type XtSessionItem = {
  id: string
  tabId: string | null
  workspaceId: string
  workspaceLabel: string
  hostId: ExecutionHostId
  hostLabel: string | null
  isRemote: boolean
  isBot: boolean
  botId: string | null
  title: string
  forkBadge?: string | null
  shortId: string
  agentType: string | null
  model: string | null
  status: XtSessionStatus
  hasBackgroundTask: boolean
  prompt: string
  updatedAt: number
  completedAt: number | null
  durationMs: number | null
  lastVisitedAt: number | null
  isActive: boolean
  rank: number | null
  percent: number | null
  strength: number | null
  sortOrder: number
}

export type XtSessionGroup = {
  key: string
  label: string
  hostLabel: string | null
  isBot: boolean
  isRemote: boolean
  items: XtSessionItem[]
}

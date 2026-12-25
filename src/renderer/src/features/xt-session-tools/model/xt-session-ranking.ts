import {
  projectedStructuredChatTabSavedName,
  type StructuredChatTabNames
} from '@/runtime/native-chat/naming/structured-chat-tab-name'
import {
  readLiveTabLabel,
  readLiveTerminalTabTitle
} from '@/store/keyed-subscriptions/live-tab-title-store'
import type { AgentStatusEntry } from '../../../../../shared/agent-status/contracts/agent-status-types'
import {
  parseExecutionHostId,
  type ExecutionHostId
} from '../../../../../shared/execution-host/execution-host'
import type { PublicKnownRuntimeEnvironment } from '../../../../../shared/remote-runtime/host-catalog/runtime-environments'
import type { Tab } from '../../../../../shared/workspace-layout/tab-groups/tab-types'
import type {
  XtHistoryMode,
  XtSessionGroup,
  XtSessionItem,
  XtSessionStatus
} from './xt-session-target'

export function resolveTabTitle(
  tab: Tab,
  statusEntry?: AgentStatusEntry,
  chatNames?: StructuredChatTabNames
): string {
  const structuredSavedName = chatNames ? projectedStructuredChatTabSavedName(tab, chatNames) : null
  const liveLabel = readLiveTabLabel(tab.id, tab.label)
  const liveTerminalTitle = readLiveTerminalTabTitle(tab.id, '')
  const promptLine = statusEntry?.prompt?.trim().split(/\r?\n/)[0]?.trim()
  const candidates = [
    tab.customLabel,
    structuredSavedName,
    tab.aiVaultTitle?.title,
    tab.generatedLabel,
    liveLabel,
    liveTerminalTitle,
    tab.label,
    statusEntry?.orchestration?.taskTitle,
    statusEntry?.terminalTitle,
    promptLine
  ]
  for (const candidate of candidates) {
    const trimmed = candidate?.trim()
    if (trimmed) {
      return trimmed
    }
  }
  return '未命名会话'
}

export function formatShortSessionId(sessionId: string): string {
  const clean = sessionId.replace(/[^a-zA-Z0-9]/g, '')
  return clean.length > 5 ? clean.slice(-5) : clean || sessionId.slice(0, 5)
}

export function isRemoteExecutionHost(hostId: ExecutionHostId): boolean {
  const parsed = parseExecutionHostId(hostId)
  if (!parsed || parsed.kind === 'local') {
    return false
  }
  // In web-client mode, `runtime:web-*` is the connected primary Orca host rather than a remote peer.
  if (parsed.kind === 'runtime' && parsed.environmentId.startsWith('web-')) {
    return false
  }
  return true
}

export function formatHostLabel(
  hostId: ExecutionHostId,
  runtimeEnvironments?: readonly Pick<PublicKnownRuntimeEnvironment, 'id' | 'name'>[]
): string | null {
  if (!isRemoteExecutionHost(hostId)) {
    return null
  }
  const parsed = parseExecutionHostId(hostId)
  if (!parsed || parsed.kind === 'local') {
    return null
  }
  if (parsed.kind === 'runtime') {
    const matched = runtimeEnvironments?.find((env) => env.id === parsed.environmentId)
    const resolvedName = matched?.name?.trim()
    return resolvedName || parsed.environmentId
  }
  return parsed.targetId
}

export function formatXtWorkspaceScopeLabel(input: {
  isRemote: boolean
  hostLabel: string | null
  label: string
}): string {
  if (input.isRemote) {
    return input.hostLabel ? `远程 · ${input.hostLabel} · ${input.label}` : `远程 · ${input.label}`
  }
  return `本地 · ${input.label}`
}

function groupSessions(items: XtSessionItem[]): XtSessionGroup[] {
  const groups = new Map<string, XtSessionGroup>()
  for (const item of items) {
    const normalizedHostKey = item.isRemote ? item.hostId : 'local'
    const key = item.isBot
      ? `bot:${normalizedHostKey}`
      : `${normalizedHostKey}::${item.workspaceId}`
    const existing = groups.get(key)
    if (existing) {
      existing.items.push(item)
      continue
    }
    groups.set(key, {
      key,
      label: item.isBot ? 'Bots' : item.workspaceLabel,
      hostLabel: item.hostLabel,
      isBot: item.isBot,
      isRemote: item.isRemote,
      items: [item]
    })
  }
  return Array.from(groups.values())
}

export function rankAndGroupXtSessions(
  visible: readonly XtSessionItem[],
  mode: XtHistoryMode,
  limitInput: number
): {
  pinnedItems: XtSessionItem[]
  historyGroups: XtSessionGroup[]
  shownCount: number
  totalCandidateCount: number
} {
  const pinnedRank = (status: XtSessionStatus): number => {
    if (status === 'waiting' || status === 'blocked') {
      return 0
    }
    if (status === 'working') {
      return 1
    }
    return 2
  }

  const categoryRank = (item: XtSessionItem): number => {
    if (item.isBot) {
      return 0
    }
    if (!item.isRemote) {
      return 1
    }
    return 2
  }

  const pinnedItems = visible
    .filter(
      (item) => item.status === 'waiting' || item.status === 'blocked' || item.status === 'working'
    )
    .sort(
      (a, b) =>
        pinnedRank(a.status) - pinnedRank(b.status) ||
        categoryRank(a) - categoryRank(b) ||
        a.sortOrder - b.sortOrder ||
        a.id.localeCompare(b.id)
    )

  const sidebarOrdered = [...visible].sort(
    (a, b) => categoryRank(a) - categoryRank(b) || a.sortOrder - b.sortOrder
  )

  const modeTimestamp = (item: XtSessionItem): number => {
    if (mode === 'done') {
      return item.status === 'done' || item.completedAt !== null
        ? (item.completedAt ?? item.updatedAt)
        : 0
    }
    if (mode === 'operation') {
      return item.updatedAt
    }
    return item.lastVisitedAt ?? 0
  }

  const eligible = sidebarOrdered.filter((item) => modeTimestamp(item) > 0)
  const limit = Math.max(1, limitInput)
  const topRecent = [...eligible]
    .sort((a, b) => modeTimestamp(b) - modeTimestamp(a))
    .slice(0, limit)
  const rankByItem = new Map<XtSessionItem, number>(topRecent.map((item, index) => [item, index]))

  const rankedInSidebarOrder: XtSessionItem[] = []
  for (const item of eligible) {
    const index = rankByItem.get(item)
    if (index === undefined) {
      continue
    }
    rankedInSidebarOrder.push({
      ...item,
      rank: index + 1,
      percent: Math.round((100 * (limit - index)) / limit),
      strength: limit === 1 ? 1 : 1 - (0.7 * index) / (limit - 1)
    })
  }

  return {
    pinnedItems,
    historyGroups: groupSessions(rankedInSidebarOrder),
    shownCount: rankedInSidebarOrder.length,
    totalCandidateCount: eligible.length
  }
}

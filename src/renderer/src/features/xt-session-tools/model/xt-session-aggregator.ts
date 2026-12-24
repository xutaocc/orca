import type { AgentStatusEntry } from '../../../../../shared/agent-status/contracts/agent-status-types'
import { chatPaneKey } from '../../../../../shared/agent-session/view/chat-pane-address'
import type { Bot } from '../../../../../shared/bot-types'
import {
  LOCAL_EXECUTION_HOST_ID,
  parseExecutionHostId,
  type ExecutionHostId
} from '../../../../../shared/execution-host/execution-host'
import type { FolderWorkspace } from '../../../../../shared/folder-workspaces/folder-workspace-types'
import type { Repo } from '../../../../../shared/repository/repo-types'
import type { Tab } from '../../../../../shared/workspace-layout/tab-groups/tab-types'
import { folderWorkspaceKey } from '../../../../../shared/workspace/identity/workspace-scope'
import type { Worktree } from '../../../../../shared/worktree/types'
import type { XtRecentSession } from '../history/xt-session-history'
import type {
  XtSessionGroup,
  XtSessionItem,
  XtSessionStatus,
  XtSettings
} from './xt-session-target'

export type XtAggregationInputs = {
  unifiedTabsByWorktree: Readonly<Record<string, readonly Tab[]>>
  agentStatusByPaneKey: { get: (key: string) => AgentStatusEntry | undefined }
  repos: readonly Repo[]
  worktreesByRepo: Readonly<Record<string, readonly Worktree[]>>
  folderWorkspaces: readonly FolderWorkspace[]
  bots: readonly Bot[]
  activeWorktreeId: string | null
  activeTabId: string | null
  recentSessions: readonly XtRecentSession[]
  settings: XtSettings
  now: number
}

export type XtAggregatedView = {
  activeSession: XtSessionItem | null
  pinnedItems: XtSessionItem[]
  historyGroups: XtSessionGroup[]
  shownCount: number
  totalCandidateCount: number
}

type WorkspaceMeta = {
  label: string
  hostId: ExecutionHostId
  isBot: boolean
  botId: string | null
}

export function resolveTabTitle(tab: Tab): string {
  const candidates = [tab.customLabel, tab.aiVaultTitle?.title, tab.generatedLabel, tab.label]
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

export function formatHostLabel(hostId: ExecutionHostId): string | null {
  const parsed = parseExecutionHostId(hostId)
  if (!parsed || parsed.kind === 'local') {
    return null
  }
  return parsed.kind === 'runtime' ? parsed.environmentId : parsed.targetId
}

function buildWorkspaceIndex(inputs: XtAggregationInputs): Map<string, WorkspaceMeta> {
  const map = new Map<string, WorkspaceMeta>()
  const repoById = new Map<string, Repo>()
  for (const repo of inputs.repos) {
    repoById.set(repo.id, repo)
  }
  for (const [repoId, worktrees] of Object.entries(inputs.worktreesByRepo)) {
    const repo = repoById.get(repoId)
    const repoName = repo?.displayName?.trim() || ''
    for (const wt of worktrees) {
      const wtName = wt.displayName?.trim() || wt.branch?.trim() || wt.id
      const label = repoName && repoName !== wtName ? `${repoName} · ${wtName}` : wtName
      const hostId = (repo?.executionHostId ?? LOCAL_EXECUTION_HOST_ID) as ExecutionHostId
      map.set(wt.id, { label, hostId, isBot: false, botId: null })
    }
  }
  for (const folder of inputs.folderWorkspaces) {
    const key = folderWorkspaceKey(folder.id)
    const hostId = (folder.executionHostId ?? LOCAL_EXECUTION_HOST_ID) as ExecutionHostId
    map.set(key, {
      label: folder.name?.trim() || folder.folderPath || folder.id,
      hostId,
      isBot: false,
      botId: null
    })
  }
  for (const bot of inputs.bots) {
    const key = folderWorkspaceKey(bot.folderWorkspaceId)
    map.set(key, {
      label: bot.name?.trim() || 'Bot',
      hostId: bot.hostId,
      isBot: true,
      botId: bot.id
    })
  }
  return map
}

function mapStatus(entry: AgentStatusEntry | undefined): XtSessionStatus {
  if (!entry) {
    return 'idle'
  }
  return entry.state
}

function computeDurationMs(entry: AgentStatusEntry | undefined, now: number): number | null {
  if (!entry) {
    return null
  }
  const start = entry.turnStartedAt ?? entry.stateStartedAt
  if (!Number.isFinite(start) || start <= 0) {
    return null
  }
  if (entry.state === 'working') {
    return Math.max(0, now - start)
  }
  if (entry.state === 'done' && entry.turnEndedAt && entry.turnEndedAt >= start) {
    return entry.turnEndedAt - start
  }
  return null
}

function groupSessions(items: XtSessionItem[]): XtSessionGroup[] {
  const groups = new Map<string, XtSessionGroup>()
  for (const item of items) {
    const key = item.isBot ? `bot:${item.hostId}` : `${item.hostId}::${item.workspaceId}`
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

export function collectXtSessions(inputs: XtAggregationInputs): XtAggregatedView {
  const workspaceIndex = buildWorkspaceIndex(inputs)
  const recentMap = new Map<string, XtRecentSession>()
  for (const entry of inputs.recentSessions) {
    recentMap.set(`${entry.workspaceId}::${entry.id}`, entry)
  }

  const allByKey = new Map<string, XtSessionItem>()
  let activeSession: XtSessionItem | null = null

  for (const [workspaceId, tabs] of Object.entries(inputs.unifiedTabsByWorktree)) {
    const wsMeta = workspaceIndex.get(workspaceId)
    for (const tab of tabs) {
      if (tab.contentType !== 'agent-session') {
        continue
      }
      const hostId = (tab.executionHostId ??
        wsMeta?.hostId ??
        LOCAL_EXECUTION_HOST_ID) as ExecutionHostId
      const isRemote = hostId !== LOCAL_EXECUTION_HOST_ID
      const isBot = wsMeta?.isBot ?? false
      const statusEntry = inputs.agentStatusByPaneKey.get(chatPaneKey(tab.entityId))
      const status = mapStatus(statusEntry)
      const key = `${workspaceId}::${tab.entityId}`
      const recent = recentMap.get(key)
      const isActive = workspaceId === inputs.activeWorktreeId && tab.id === inputs.activeTabId
      const updatedAt = Math.max(
        statusEntry?.updatedAt ?? 0,
        tab.lastFocusedAt ?? 0,
        tab.createdAt ?? 0,
        recent?.visitedAt ?? 0
      )
      const completedAt =
        status === 'done' ? (statusEntry?.turnEndedAt ?? statusEntry?.updatedAt ?? null) : null
      const item: XtSessionItem = {
        id: tab.entityId,
        tabId: tab.id,
        workspaceId,
        workspaceLabel: wsMeta?.label ?? workspaceId,
        hostId,
        hostLabel: formatHostLabel(hostId),
        isRemote,
        isBot,
        botId: wsMeta?.botId ?? null,
        title: resolveTabTitle(tab),
        shortId: formatShortSessionId(tab.entityId),
        agentType: statusEntry?.agentType ?? tab.agentSessionAgent ?? null,
        model: statusEntry?.model ?? null,
        status,
        prompt: statusEntry?.prompt?.trim() ?? '',
        updatedAt,
        completedAt,
        durationMs: computeDurationMs(statusEntry, inputs.now),
        lastVisitedAt: recent?.visitedAt ?? tab.lastFocusedAt ?? null,
        isActive
      }
      allByKey.set(key, item)
      if (isActive) {
        activeSession = item
      }
    }
  }

  // Merge persisted visit history entries even if their tabs are currently closed.
  for (const recent of inputs.recentSessions) {
    const key = `${recent.workspaceId}::${recent.id}`
    if (allByKey.has(key)) {
      continue
    }
    const wsMeta = workspaceIndex.get(recent.workspaceId)
    const hostId = (recent.hostId ?? wsMeta?.hostId ?? LOCAL_EXECUTION_HOST_ID) as ExecutionHostId
    const isRemote = hostId !== LOCAL_EXECUTION_HOST_ID
    const isBot = Boolean(recent.botId || wsMeta?.isBot)
    allByKey.set(key, {
      id: recent.id,
      tabId: null,
      workspaceId: recent.workspaceId,
      workspaceLabel: recent.workspaceLabel || wsMeta?.label || recent.workspaceId,
      hostId,
      hostLabel: formatHostLabel(hostId),
      isRemote,
      isBot,
      botId: recent.botId ?? wsMeta?.botId ?? null,
      title: recent.title || '未命名会话',
      shortId: formatShortSessionId(recent.id),
      agentType: null,
      model: null,
      status: 'idle',
      prompt: '',
      updatedAt: recent.visitedAt,
      completedAt: null,
      durationMs: null,
      lastVisitedAt: recent.visitedAt,
      isActive: false
    })
  }

  const visible = Array.from(allByKey.values()).filter((item) => {
    if (item.isBot && !inputs.settings.includeBots) {
      return false
    }
    if (item.isRemote && !inputs.settings.includeRemote) {
      return false
    }
    return true
  })

  const pinnedRank = (status: XtSessionStatus): number => {
    if (status === 'waiting' || status === 'blocked') {
      return 0
    }
    if (status === 'working') {
      return 1
    }
    return 2
  }

  const pinnedItems = visible
    .filter(
      (item) => item.status === 'waiting' || item.status === 'blocked' || item.status === 'working'
    )
    .sort((a, b) => pinnedRank(a.status) - pinnedRank(b.status) || b.updatedAt - a.updatedAt)

  let candidates: XtSessionItem[]
  if (inputs.settings.mode === 'done') {
    candidates = visible
      .filter((item) => item.status === 'done' || item.completedAt !== null)
      .sort((a, b) => (b.completedAt ?? b.updatedAt) - (a.completedAt ?? a.updatedAt))
  } else if (inputs.settings.mode === 'operation') {
    candidates = [...visible].sort((a, b) => b.updatedAt - a.updatedAt)
  } else {
    candidates = visible
      .filter((item) => item.lastVisitedAt !== null)
      .sort((a, b) => (b.lastVisitedAt ?? 0) - (a.lastVisitedAt ?? 0))
  }

  const limited = candidates.slice(0, inputs.settings.limit)
  return {
    activeSession,
    pinnedItems,
    historyGroups: groupSessions(limited),
    shownCount: limited.length,
    totalCandidateCount: candidates.length
  }
}

import type { StructuredChatTabNames } from '@/runtime/native-chat/naming/structured-chat-tab-name'
import type { AgentStatusEntry } from '../../../../../shared/agent-status/contracts/agent-status-types'
import { chatPaneKey } from '../../../../../shared/agent-session/view/chat-pane-address'
import type { Bot } from '../../../../../shared/bot-types'
import {
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../../../../shared/execution-host/execution-host'
import type { FolderWorkspace } from '../../../../../shared/folder-workspaces/folder-workspace-types'
import type { PublicKnownRuntimeEnvironment } from '../../../../../shared/remote-runtime/host-catalog/runtime-environments'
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
import {
  formatHostLabel,
  formatShortSessionId,
  isRemoteExecutionHost,
  rankAndGroupXtSessions,
  resolveTabTitle
} from './xt-session-ranking'

export { formatHostLabel, formatShortSessionId, isRemoteExecutionHost, resolveTabTitle }

export type XtAggregationInputs = {
  unifiedTabsByWorktree: Readonly<Record<string, readonly Tab[]>>
  agentStatusByPaneKey: { get: (key: string) => AgentStatusEntry | undefined }
  repos: readonly Repo[]
  worktreesByRepo: Readonly<Record<string, readonly Worktree[]>>
  folderWorkspaces: readonly FolderWorkspace[]
  bots: readonly Bot[]
  runtimeEnvironments?: readonly Pick<PublicKnownRuntimeEnvironment, 'id' | 'name'>[]
  chatNames?: StructuredChatTabNames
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
  order: number
}

function buildWorkspaceIndex(inputs: XtAggregationInputs): Map<string, WorkspaceMeta> {
  const map = new Map<string, WorkspaceMeta>()
  const repoById = new Map<string, Repo>()
  let order = 0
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
      map.set(wt.id, { label, hostId, isBot: false, botId: null, order })
      order += 1
    }
  }
  for (const folder of inputs.folderWorkspaces) {
    const key = folderWorkspaceKey(folder.id)
    const hostId = (folder.executionHostId ?? LOCAL_EXECUTION_HOST_ID) as ExecutionHostId
    map.set(key, {
      label: folder.name?.trim() || folder.folderPath || folder.id,
      hostId,
      isBot: false,
      botId: null,
      order
    })
    order += 1
  }
  for (const bot of inputs.bots) {
    const key = folderWorkspaceKey(bot.folderWorkspaceId)
    map.set(key, {
      label: bot.name?.trim() || 'Bot',
      hostId: bot.hostId,
      isBot: true,
      botId: bot.id,
      order
    })
    order += 1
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

export function collectXtSessions(inputs: XtAggregationInputs): XtAggregatedView {
  const workspaceIndex = buildWorkspaceIndex(inputs)
  const recentMap = new Map<string, XtRecentSession>()
  for (const entry of inputs.recentSessions) {
    recentMap.set(`${entry.workspaceId}::${entry.id}`, entry)
  }

  const allByKey = new Map<string, XtSessionItem>()
  let activeSession: XtSessionItem | null = null
  let fallbackOrder = 10_000

  for (const [workspaceId, tabs] of Object.entries(inputs.unifiedTabsByWorktree)) {
    const wsMeta = workspaceIndex.get(workspaceId)
    const wsOrder = wsMeta?.order ?? fallbackOrder
    fallbackOrder += 1
    if (wsMeta?.isBot) {
      const sessionTabs = tabs.filter((tab) => tab.contentType === 'agent-session')
      // Prefer the Bot's primary Home chat tab over internal auxiliary tabs such as Look around.
      const primaryTab =
        sessionTabs.find((tab) => tab.label?.trim().toLowerCase() === 'home') ??
        sessionTabs.find((tab) => tab.label?.trim().toLowerCase() !== 'look around') ??
        sessionTabs[0]
      if (!primaryTab) {
        continue
      }
      const hostId = (primaryTab.executionHostId ??
        wsMeta.hostId ??
        LOCAL_EXECUTION_HOST_ID) as ExecutionHostId
      const statusEntry = inputs.agentStatusByPaneKey.get(chatPaneKey(primaryTab.entityId))
      const status = mapStatus(statusEntry)
      const botKey = `bot::${workspaceId}`
      const recent =
        recentMap.get(`${workspaceId}::${primaryTab.entityId}`) ??
        inputs.recentSessions.find((entry) => entry.workspaceId === workspaceId)
      const isActive =
        workspaceId === inputs.activeWorktreeId &&
        sessionTabs.some((tab) => tab.id === inputs.activeTabId)
      const updatedAt = Math.max(
        statusEntry?.updatedAt ?? 0,
        primaryTab.lastFocusedAt ?? 0,
        primaryTab.createdAt ?? 0,
        recent?.visitedAt ?? 0
      )
      const completedAt =
        status === 'done' ? (statusEntry?.turnEndedAt ?? statusEntry?.updatedAt ?? null) : null
      const item: XtSessionItem = {
        id: primaryTab.entityId,
        tabId: primaryTab.id,
        workspaceId,
        workspaceLabel: 'Bots',
        hostId,
        hostLabel: formatHostLabel(hostId, inputs.runtimeEnvironments),
        isRemote: isRemoteExecutionHost(hostId),
        isBot: true,
        botId: wsMeta.botId,
        title: wsMeta.label,
        shortId: formatShortSessionId(primaryTab.entityId),
        agentType: statusEntry?.agentType ?? primaryTab.agentSessionAgent ?? null,
        model: statusEntry?.model ?? null,
        status,
        prompt: statusEntry?.prompt?.trim() ?? '',
        updatedAt,
        completedAt,
        durationMs: computeDurationMs(statusEntry, inputs.now),
        lastVisitedAt: recent?.visitedAt ?? primaryTab.lastFocusedAt ?? null,
        isActive,
        rank: null,
        percent: null,
        strength: null,
        sortOrder: wsOrder * 1000
      }
      allByKey.set(botKey, item)
      if (isActive) {
        activeSession = item
      }
      continue
    }
    for (let tabIndex = 0; tabIndex < tabs.length; tabIndex += 1) {
      const tab = tabs[tabIndex]
      if (tab.contentType !== 'agent-session') {
        continue
      }
      const hostId = (tab.executionHostId ??
        wsMeta?.hostId ??
        LOCAL_EXECUTION_HOST_ID) as ExecutionHostId
      const isRemote = isRemoteExecutionHost(hostId)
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
        hostLabel: formatHostLabel(hostId, inputs.runtimeEnvironments),
        isRemote,
        isBot,
        botId: wsMeta?.botId ?? null,
        title: resolveTabTitle(tab, statusEntry, inputs.chatNames),
        shortId: formatShortSessionId(tab.entityId),
        agentType: statusEntry?.agentType ?? tab.agentSessionAgent ?? null,
        model: statusEntry?.model ?? null,
        status,
        prompt: statusEntry?.prompt?.trim() ?? '',
        updatedAt,
        completedAt,
        durationMs: computeDurationMs(statusEntry, inputs.now),
        lastVisitedAt: recent?.visitedAt ?? tab.lastFocusedAt ?? null,
        isActive,
        rank: null,
        percent: null,
        strength: null,
        sortOrder: wsOrder * 1000 + (Number.isFinite(tab.sortOrder) ? tab.sortOrder : tabIndex)
      }
      allByKey.set(key, item)
      if (isActive) {
        activeSession = item
      }
    }
  }

  // Merge persisted visit history entries even if their tabs are currently closed.
  for (const recent of inputs.recentSessions) {
    const wsMeta = workspaceIndex.get(recent.workspaceId)
    const hostId = (recent.hostId ?? wsMeta?.hostId ?? LOCAL_EXECUTION_HOST_ID) as ExecutionHostId
    const isRemote = isRemoteExecutionHost(hostId)
    const isBot = Boolean(recent.botId || wsMeta?.isBot)
    const key = isBot ? `bot::${recent.workspaceId}` : `${recent.workspaceId}::${recent.id}`
    if (allByKey.has(key)) {
      continue
    }
    const wsOrder = wsMeta?.order ?? fallbackOrder
    fallbackOrder += 1
    allByKey.set(key, {
      id: recent.id,
      tabId: null,
      workspaceId: recent.workspaceId,
      workspaceLabel: isBot ? 'Bots' : recent.workspaceLabel || wsMeta?.label || recent.workspaceId,
      hostId,
      hostLabel: formatHostLabel(hostId, inputs.runtimeEnvironments),
      isRemote,
      isBot,
      botId: recent.botId ?? wsMeta?.botId ?? null,
      title: isBot ? wsMeta?.label || recent.title || 'Bot' : recent.title || '未命名会话',
      shortId: formatShortSessionId(recent.id),
      agentType: null,
      model: null,
      status: 'idle',
      prompt: '',
      updatedAt: recent.visitedAt,
      completedAt: null,
      durationMs: null,
      lastVisitedAt: recent.visitedAt,
      isActive: false,
      rank: null,
      percent: null,
      strength: null,
      sortOrder: wsOrder * 1000 + 999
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

  return {
    activeSession,
    ...rankAndGroupXtSessions(visible, inputs.settings.mode, inputs.settings.limit)
  }
}

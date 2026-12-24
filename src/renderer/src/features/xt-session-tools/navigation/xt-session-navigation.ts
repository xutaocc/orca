import { requestNativeChatComposerFocus } from '@/components/native-chat/composer/focus/native-chat-composer-focus-intent'
import { expandWorktreeAgentList } from '@/components/sidebar/workspace-card/activity/worktree-card-agents-expansion-state'
import { activateAiVaultStructuredSession } from '@/lib/agent-session/open/activate-ai-vault-structured-session'
import {
  activateStructuredAgentSessionById,
  activateStructuredAgentSessionTab
} from '@/lib/agent-session/structured-agent-session-tab-activation'
import { openBotHomeTab, readBots } from '@/lib/bot-catalog'
import { selectFocusedChatTab } from '@/lib/focused-chat-workers'
import { activateAndRevealWorkspaceWithOutcome } from '@/lib/workspace/activation/worktree-activation'
import { requestScrollToCurrentWorkspaceReveal } from '@/lib/workspace/navigation/scroll-to-current-workspace-status'
import { ipcOrRuntimeTargetForHostId } from '@/runtime/rpc/targets/runtime-client-target'
import { useAppStore } from '@/store/index'
import {
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../../../../shared/execution-host/execution-host'
import { folderWorkspaceKey } from '../../../../../shared/workspace/identity/workspace-scope'
import { isRemoteExecutionHost } from '../model/xt-session-ranking'
import type { XtSessionTarget } from '../model/xt-session-target'

export type XtNavigationResult =
  | { opened: true; path: 'bot' | 'tab' | 'vault' }
  | { opened: false; reason: 'invalid_target' | 'workspace_refused' | 'session_unavailable' }

function findMatchingBot(target: XtSessionTarget) {
  const bots = readBots()
  if (target.botId) {
    const byId = bots.find((bot) => bot.id === target.botId)
    if (byId) {
      return byId
    }
  }
  return bots.find((bot) => folderWorkspaceKey(bot.folderWorkspaceId) === target.workspaceId)
}

function expandParentGroupIfCollapsed(workspaceId: string, hostId: ExecutionHostId): void {
  const state = useAppStore.getState()
  const collapsed = state.collapsedGroups
  if (!collapsed || collapsed.size === 0) {
    return
  }
  const wt = state.getKnownWorktreeById(workspaceId, hostId)
  const keysToExpand = new Set<string>()
  if (wt?.repoId) {
    keysToExpand.add(wt.repoId)
    const repo = state.repos.find((entry) => entry.id === wt.repoId)
    if (repo?.projectGroupId) {
      keysToExpand.add(repo.projectGroupId)
    }
  }
  for (const folder of state.folderWorkspaces) {
    if (folderWorkspaceKey(folder.id) === workspaceId) {
      if (folder.projectGroupId) {
        keysToExpand.add(folder.projectGroupId)
      }
      if (folder.projectId) {
        keysToExpand.add(folder.projectId)
      }
    }
  }
  let changed = false
  const next = new Set(collapsed)
  for (const key of keysToExpand) {
    if (next.delete(key)) {
      changed = true
    }
  }
  if (changed) {
    state.setCollapsedGroups(next)
  }
}

let pendingCenterTimer: number | null = null
let pendingCenterFollowupTimer: number | null = null

function cancelPendingCenterScroll(): void {
  if (pendingCenterTimer !== null) {
    window.clearTimeout(pendingCenterTimer)
    pendingCenterTimer = null
  }
  if (pendingCenterFollowupTimer !== null) {
    window.clearTimeout(pendingCenterFollowupTimer)
    pendingCenterFollowupTimer = null
  }
}

function centerActiveSidebarRow(isBot: boolean): boolean {
  if (typeof document === 'undefined') {
    return false
  }
  const selector = isBot
    ? '[data-bot-sidebar-list] [aria-current="true"], [data-bot-sidebar-list] [data-active="true"]'
    : '[data-workspace-agent-row][data-current="true"], [data-workspace-agent-row][data-focused-agent-pane="true"]'
  const targetRow = document.querySelector<HTMLElement>(selector)
  if (!targetRow) {
    return false
  }
  targetRow.scrollIntoView({ block: 'center', behavior: 'smooth' })
  return true
}

function revealAndCenterSidebarSession(
  workspaceId: string,
  hostId: ExecutionHostId,
  isBot: boolean
): void {
  cancelPendingCenterScroll()
  if (!isBot) {
    expandParentGroupIfCollapsed(workspaceId, hostId)
    expandWorktreeAgentList(workspaceId, hostId)
    if (!isRemoteExecutionHost(hostId) && hostId !== LOCAL_EXECUTION_HOST_ID) {
      expandWorktreeAgentList(workspaceId, LOCAL_EXECUTION_HOST_ID)
    }
  }
  window.requestAnimationFrame(() => {
    const focused = selectFocusedChatTab(useAppStore.getState(), workspaceId)
    if (focused) {
      requestNativeChatComposerFocus(focused.id, { revealDraft: true })
    }
    // If the active row is already mounted, center it directly without Orca's worktree-top reveal overriding scroll.
    if (centerActiveSidebarRow(isBot)) {
      return
    }
    requestScrollToCurrentWorkspaceReveal({ highlight: false })
    // Wait for the virtualizer + reveal scroll to finish mounting the expanded rows, then center the active session row.
    pendingCenterTimer = window.setTimeout(() => {
      pendingCenterTimer = null
      centerActiveSidebarRow(isBot)
    }, 90)
    pendingCenterFollowupTimer = window.setTimeout(() => {
      pendingCenterFollowupTimer = null
      centerActiveSidebarRow(isBot)
    }, 240)
  })
}

export async function openXtSession(target: XtSessionTarget): Promise<XtNavigationResult> {
  if (!target.sessionId || !target.workspaceId) {
    return { opened: false, reason: 'invalid_target' }
  }

  const matchedBot = findMatchingBot(target)
  if (matchedBot) {
    await openBotHomeTab(matchedBot)
    const botWorkspaceId = folderWorkspaceKey(matchedBot.folderWorkspaceId)
    revealAndCenterSidebarSession(botWorkspaceId, matchedBot.hostId, true)
    return { opened: true, path: 'bot' }
  }

  const hostId = target.hostId ?? LOCAL_EXECUTION_HOST_ID
  const runtimeTarget = ipcOrRuntimeTargetForHostId(hostId) ?? undefined
  const state = useAppStore.getState()

  const needsWorkspaceSwitch =
    state.activeWorktreeId !== target.workspaceId ||
    (state.activeWorkspaceExecutionHostId ?? LOCAL_EXECUTION_HOST_ID) !== hostId

  if (needsWorkspaceSwitch) {
    const outcome = activateAndRevealWorkspaceWithOutcome(target.workspaceId, {
      executionHostId: hostId,
      revealInSidebar: true
    })
    if ('refused' in outcome && outcome.refused.reason !== 'workspace-missing') {
      return { opened: false, reason: 'workspace_refused' }
    }
  }

  if (target.tabId) {
    const activatedByTabId = activateStructuredAgentSessionTab({
      worktreeId: target.workspaceId,
      tabId: target.tabId,
      sessionId: target.sessionId,
      target: runtimeTarget,
      flashPane: true
    })
    if (activatedByTabId) {
      revealAndCenterSidebarSession(target.workspaceId, hostId, false)
      return { opened: true, path: 'tab' }
    }
  }

  const activatedById = activateStructuredAgentSessionById({
    worktreeId: target.workspaceId,
    sessionId: target.sessionId,
    target: runtimeTarget
  })
  if (activatedById) {
    revealAndCenterSidebarSession(target.workspaceId, hostId, false)
    return { opened: true, path: 'tab' }
  }

  // Fall back to AI Vault structured session opening for closed, sleeping, or remote sessions.
  const openedFromVault = await activateAiVaultStructuredSession(
    {
      structuredSession: {
        sessionId: target.sessionId,
        workspaceId: target.workspaceId
      },
      executionHostId: hostId
    },
    undefined,
    runtimeTarget
  )
  if (openedFromVault) {
    revealAndCenterSidebarSession(target.workspaceId, hostId, false)
  }
  return openedFromVault
    ? { opened: true, path: 'vault' }
    : { opened: false, reason: 'session_unavailable' }
}

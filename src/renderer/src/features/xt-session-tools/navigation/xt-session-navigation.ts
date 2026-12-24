import { requestNativeChatComposerFocus } from '@/components/native-chat/composer/focus/native-chat-composer-focus-intent'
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
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import { folderWorkspaceKey } from '../../../../../shared/workspace/identity/workspace-scope'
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

export async function openXtSession(target: XtSessionTarget): Promise<XtNavigationResult> {
  if (!target.sessionId || !target.workspaceId) {
    return { opened: false, reason: 'invalid_target' }
  }

  const matchedBot = findMatchingBot(target)
  if (matchedBot) {
    await openBotHomeTab(matchedBot)
    const botWorkspaceId = folderWorkspaceKey(matchedBot.folderWorkspaceId)
    window.requestAnimationFrame(() => {
      requestScrollToCurrentWorkspaceReveal({ highlight: true })
      const focused = selectFocusedChatTab(useAppStore.getState(), botWorkspaceId)
      if (focused) {
        requestNativeChatComposerFocus(focused.id, { revealDraft: true })
      }
    })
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
      return { opened: true, path: 'tab' }
    }
  }

  const activatedById = activateStructuredAgentSessionById({
    worktreeId: target.workspaceId,
    sessionId: target.sessionId,
    target: runtimeTarget
  })
  if (activatedById) {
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
  return openedFromVault
    ? { opened: true, path: 'vault' }
    : { opened: false, reason: 'session_unavailable' }
}

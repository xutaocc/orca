import { structuredChatForkSourceId } from '@/runtime/native-chat/naming/structured-chat-shown-name'
import { resolveStructuredChatTabName } from '@/runtime/native-chat/naming/structured-chat-tab-name'
import { structuredAgentSessionTargetForHost } from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import { getStructuredAgentSessionStatusFeed } from '@/runtime/native-chat/status/structured-agent-session-status-feed'
import { useAppStore } from '@/store/index'
import { useAppStoreEntry } from '@/store/use-app-store-keys'

/**
 * Computes a stable 1-based fork index (1, 2, ...) for a forked chat row in the left sidebar
 * when multiple forked tabs in the same worktree share the same displayed title.
 * Returns null for non-forked rows or when only one fork has that title.
 */
export function useXtSidebarForkIndex(args: {
  enabled: boolean
  worktreeId: string
  tabId: string
  title: string
}): number | null {
  const { enabled, worktreeId, tabId, title } = args
  const tabs = useAppStoreEntry('unifiedTabsByWorktree', enabled ? worktreeId : null)
  if (!enabled || !tabs || tabs.length < 2) {
    return null
  }

  const normalizedTitle = title.trim().toLowerCase()
  if (!normalizedTitle) {
    return null
  }

  const state = useAppStore.getState()
  const matchingForks: {
    tabId: string
    sessionId: string
    createdAt: number
    sortOrder: number
  }[] = []

  for (let index = 0; index < tabs.length; index += 1) {
    const tab = tabs[index]
    if (tab.contentType !== 'agent-session' || tab.customLabel?.trim()) {
      continue
    }
    const resolved = resolveStructuredChatTabName(tab, state)
    const target = structuredAgentSessionTargetForHost(resolved.owner)
    if (!target) {
      continue
    }
    const feed = getStructuredAgentSessionStatusFeed(target)
    const note = feed.getNamingSnapshot().get(tab.entityId)
    if (!note || note.conversationNameSource === 'user' || !structuredChatForkSourceId(note)) {
      continue
    }
    const tabTitle = (resolved.savedName ?? tab.label ?? '').trim().toLowerCase()
    if (tabTitle !== normalizedTitle) {
      continue
    }
    matchingForks.push({
      tabId: tab.id,
      sessionId: tab.entityId,
      createdAt: tab.createdAt ?? 0,
      sortOrder: Number.isFinite(tab.sortOrder) ? tab.sortOrder : index
    })
  }

  if (matchingForks.length < 2) {
    return null
  }

  matchingForks.sort((a, b) => {
    if (a.createdAt !== b.createdAt) {
      return a.createdAt - b.createdAt
    }
    if (a.sortOrder !== b.sortOrder) {
      return a.sortOrder - b.sortOrder
    }
    return a.sessionId.localeCompare(b.sessionId)
  })

  const position = matchingForks.findIndex((entry) => entry.tabId === tabId)
  return position !== -1 ? position + 1 : null
}

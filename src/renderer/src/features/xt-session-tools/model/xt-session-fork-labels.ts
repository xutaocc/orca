import { structuredChatForkSourceId } from '@/runtime/native-chat/naming/structured-chat-shown-name'
import type { StructuredChatTabNames } from '@/runtime/native-chat/naming/structured-chat-tab-name'
import { structuredAgentSessionTargetForHost } from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import { getStructuredAgentSessionStatusFeed } from '@/runtime/native-chat/status/structured-agent-session-status-feed'
import type { XtSessionItem } from './xt-session-target'

/**
 * Reads fork-source session IDs for currently open chat tabs from each host's naming feed.
 * Only marks sessions that have not been explicitly renamed by the user.
 */
export function readXtForkSourceBySession(
  chatNames: StructuredChatTabNames | undefined
): ReadonlyMap<string, string> {
  const result = new Map<string, string>()
  if (!chatNames || chatNames.size === 0) {
    return result
  }
  for (const [tab, meta] of chatNames) {
    if (tab.customLabel?.trim()) {
      continue
    }
    const target = structuredAgentSessionTargetForHost(meta.owner)
    if (!target) {
      continue
    }
    const feed = getStructuredAgentSessionStatusFeed(target)
    const note = feed.getNamingSnapshot().get(meta.sessionId)
    if (!note || note.conversationNameSource === 'user') {
      continue
    }
    const sourceId = structuredChatForkSourceId(note)
    if (sourceId) {
      result.set(`${tab.worktreeId}::${meta.sessionId}`, sourceId)
    }
  }
  return result
}

/**
 * Assigns compact, stable fork badges ("分支" or "分支1" / "分支2" ...) to forked sessions.
 * Same-workspace forks sharing the same title are numbered in ascending creation order so
 * badges stay stable even as sessions are updated or visited.
 */
export function applyXtForkBadges(
  items: Iterable<XtSessionItem>,
  forkSourceByKey: ReadonlyMap<string, string> | undefined,
  createdAtByKey: ReadonlyMap<string, number>
): void {
  if (!forkSourceByKey || forkSourceByKey.size === 0) {
    return
  }

  const groups = new Map<string, XtSessionItem[]>()
  for (const item of items) {
    if (item.isBot) {
      continue
    }
    const key = `${item.workspaceId}::${item.id}`
    if (!forkSourceByKey.has(key)) {
      continue
    }
    const normalizedTitle = item.title.trim().toLowerCase()
    const groupKey = `${item.workspaceId}::${normalizedTitle}`
    const bucket = groups.get(groupKey)
    if (bucket) {
      bucket.push(item)
    } else {
      groups.set(groupKey, [item])
    }
  }

  for (const bucket of groups.values()) {
    if (bucket.length === 1) {
      bucket[0].forkBadge = '分支'
      continue
    }
    bucket.sort((a, b) => {
      const aCreated = createdAtByKey.get(`${a.workspaceId}::${a.id}`) ?? Number.MAX_SAFE_INTEGER
      const bCreated = createdAtByKey.get(`${b.workspaceId}::${b.id}`) ?? Number.MAX_SAFE_INTEGER
      if (aCreated !== bCreated) {
        return aCreated - bCreated
      }
      if (a.sortOrder !== b.sortOrder) {
        return a.sortOrder - b.sortOrder
      }
      return a.id.localeCompare(b.id)
    })
    for (let index = 0; index < bucket.length; index += 1) {
      bucket[index].forkBadge = `分支${index + 1}`
    }
  }
}

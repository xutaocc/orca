import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { useBots } from '@/lib/bot-catalog'
import { useStructuredChatTabNames } from '@/runtime/native-chat/naming/structured-chat-name-observation'
import { useLiveTabTitlesVersion } from '@/store/keyed-subscriptions/use-keyed-store-hooks'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import {
  clearXtRecentSessions,
  readXtRecentSessions,
  rememberXtSession,
  subscribeXtRecentSessions
} from '../history/xt-session-history'
import { collectXtSessions, type XtAggregatedView } from '../model/xt-session-aggregator'
import { readXtForkSourceBySession } from '../model/xt-session-fork-labels'
import type { XtSessionItem, XtSettings } from '../model/xt-session-target'
import { openXtSession, type XtNavigationResult } from '../navigation/xt-session-navigation'
import {
  readXtSettings,
  subscribeXtSettings,
  updateXtSettings
} from '../settings/xt-settings-storage'

export function useXtSessions(): {
  view: XtAggregatedView
  settings: XtSettings
  bots: ReturnType<typeof useBots>
  now: number
  navError: string | null
  clearNavError: () => void
  updateSettings: (patch: Partial<XtSettings>) => void
  clearVisitHistory: () => void
  refreshNow: () => void
  openItem: (item: XtSessionItem) => Promise<XtNavigationResult>
} {
  const activeWorktreeId = useAppStoreKey('activeWorktreeId')
  const activeTabId = useAppStoreKey('activeTabId')
  const groupsByWorktree = useAppStoreKey('groupsByWorktree')
  const activeGroupIdByWorktree = useAppStoreKey('activeGroupIdByWorktree')
  const unifiedTabsByWorktree = useAppStoreKey('unifiedTabsByWorktree')
  const repos = useAppStoreKey('repos')
  const worktreesByRepo = useAppStoreKey('worktreesByRepo')
  const folderWorkspaces = useAppStoreKey('folderWorkspaces')
  const runtimeEnvironments = useAppStoreKey('runtimeEnvironments')
  const agentStatusByPaneKey = useAppStoreKey('agentStatusByPaneKey')
  const liveTabTitlesVersion = useLiveTabTitlesVersion(true)
  const chatNames = useStructuredChatTabNames()

  const focusedTabId = useMemo(() => {
    if (!activeWorktreeId) {
      return activeTabId
    }
    const groups = groupsByWorktree[activeWorktreeId]
    const groupId = activeGroupIdByWorktree[activeWorktreeId] ?? groups?.[0]?.id
    const groupActiveTabId = groups?.find((group) => group.id === groupId)?.activeTabId ?? null
    return groupActiveTabId ?? activeTabId
  }, [activeWorktreeId, activeTabId, groupsByWorktree, activeGroupIdByWorktree])

  const settings = useSyncExternalStore(subscribeXtSettings, readXtSettings, readXtSettings)
  const recentSessions = useSyncExternalStore(
    subscribeXtRecentSessions,
    readXtRecentSessions,
    readXtRecentSessions
  )
  const bots = useBots(settings.includeBots)

  const [now, setNow] = useState<number>(() => Date.now())
  const [navError, setNavError] = useState<string | null>(null)

  const view = useMemo(
    () =>
      collectXtSessions({
        unifiedTabsByWorktree,
        agentStatusByPaneKey,
        repos,
        worktreesByRepo,
        folderWorkspaces,
        bots,
        runtimeEnvironments,
        chatNames,
        forkSourceByKey: readXtForkSourceBySession(chatNames),
        activeWorktreeId,
        activeTabId: focusedTabId,
        recentSessions,
        settings,
        now
      }),
    [
      unifiedTabsByWorktree,
      agentStatusByPaneKey,
      repos,
      worktreesByRepo,
      folderWorkspaces,
      bots,
      runtimeEnvironments,
      chatNames,
      activeWorktreeId,
      focusedTabId,
      recentSessions,
      settings,
      now,
      liveTabTitlesVersion
    ]
  )

  // Automatically record visits when the active agent-session changes anywhere in Orca.
  const activeSession = view.activeSession
  const activeId = activeSession?.id ?? null
  const activeWorkspaceId = activeSession?.workspaceId ?? null
  const activeTitle = activeSession?.title ?? null
  const activeWorkspaceLabel = activeSession?.workspaceLabel ?? null
  const activeHostId = activeSession?.hostId ?? null
  const activeBotId = activeSession?.botId ?? null
  useEffect(() => {
    if (!activeId || !activeWorkspaceId || !activeTitle) {
      return
    }
    rememberXtSession({
      id: activeId,
      workspaceId: activeWorkspaceId,
      title: activeTitle,
      workspaceLabel: activeWorkspaceLabel ?? undefined,
      hostId: activeHostId ?? undefined,
      botId: activeBotId ?? undefined
    })
  }, [activeId, activeWorkspaceId, activeTitle, activeWorkspaceLabel, activeHostId, activeBotId])

  // Keep elapsed durations fresh only while there is at least one active working session.
  const hasWorking = view.pinnedItems.some((item) => item.status === 'working')
  useEffect(() => {
    if (!hasWorking) {
      return
    }
    const timer = window.setInterval(() => {
      setNow(Date.now())
    }, 10_000)
    return () => {
      window.clearInterval(timer)
    }
  }, [hasWorking])

  const openItem = useCallback(async (item: XtSessionItem): Promise<XtNavigationResult> => {
    setNavError(null)
    const result = await openXtSession({
      sessionId: item.id,
      workspaceId: item.workspaceId,
      tabId: item.tabId ?? undefined,
      hostId: item.hostId,
      botId: item.botId ?? undefined,
      title: item.title,
      workspaceLabel: item.workspaceLabel
    })
    if (result.opened) {
      rememberXtSession({
        id: item.id,
        workspaceId: item.workspaceId,
        title: item.title,
        workspaceLabel: item.workspaceLabel,
        hostId: item.hostId,
        botId: item.botId ?? undefined
      })
    } else {
      const reasonText =
        result.reason === 'workspace_refused'
          ? '目标工作区当前无法切换（可能已被其他窗口占用或不可用）'
          : '未能在目标工作区打开该会话，可能已归档或主机离线'
      setNavError(reasonText)
    }
    return result
  }, [])

  const updateSettings = useCallback((patch: Partial<XtSettings>) => {
    updateXtSettings(patch)
  }, [])

  const clearVisitHistory = useCallback(() => {
    clearXtRecentSessions()
  }, [])

  const refreshNow = useCallback(() => {
    setNow(Date.now())
    setNavError(null)
  }, [])

  const clearNavError = useCallback(() => {
    setNavError(null)
  }, [])

  return {
    view,
    settings,
    bots,
    now,
    navError,
    clearNavError,
    updateSettings,
    clearVisitHistory,
    refreshNow,
    openItem
  }
}

import { useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import { expandWorktreeAgentList } from '@/components/sidebar/workspace-card/activity/worktree-card-agents-expansion-state'
import { useAppStore } from '@/store/index'
import { chatPaneKey } from '../../../../shared/agent-session/view/chat-pane-address'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import type { Repo } from '../../../../shared/repository/repo-types'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'

export type XtSidebarBulkCloseState = {
  activeWorktreeIds: ReadonlySet<string>
  primaryWorktreeId: string | null
  selectedTabIds: ReadonlySet<string>
  lastToggledTabId: string | null
}

const EMPTY_SET: ReadonlySet<string> = new Set()

const INITIAL_STATE: XtSidebarBulkCloseState = {
  activeWorktreeIds: EMPTY_SET,
  primaryWorktreeId: null,
  selectedTabIds: EMPTY_SET,
  lastToggledTabId: null
}

let state: XtSidebarBulkCloseState = INITIAL_STATE
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot(): XtSidebarBulkCloseState {
  return state
}

function resolveClosableTabIdsForWorktree(worktreeId: string): string[] {
  const appState = useAppStore.getState()
  const tabs = appState.unifiedTabsByWorktree[worktreeId] ?? []
  return tabs
    .filter((tab) => tab.contentType === 'agent-session' || tab.contentType === 'terminal')
    .map((tab) => tab.id)
}

export function getOrderedClosableTabIds(worktreeIds: ReadonlySet<string>): string[] {
  const appState = useAppStore.getState()
  const ordered: string[] = []
  const seen = new Set<string>()
  for (const worktreeId of worktreeIds) {
    const tabs = appState.unifiedTabsByWorktree[worktreeId] ?? []
    for (const tab of tabs) {
      if (tab.contentType !== 'agent-session' && tab.contentType !== 'terminal') {
        continue
      }
      if (!seen.has(tab.id)) {
        seen.add(tab.id)
        ordered.push(tab.id)
      }
    }
  }
  return ordered
}

export function isTabWorkingInSidebar(worktreeId: string, tabId: string): boolean {
  const appState = useAppStore.getState()
  const tab = (appState.unifiedTabsByWorktree[worktreeId] ?? []).find((item) => item.id === tabId)
  if (!tab) {
    return false
  }
  if (tab.contentType === 'agent-session') {
    const entry = appState.agentStatusByPaneKey.get(chatPaneKey(tab.entityId))
    return entry?.state === 'working' && entry.workingMode !== 'monitoring'
  }
  for (const entry of appState.agentStatusByPaneKey.values()) {
    if (entry.tabId === tab.id && entry.state === 'working' && entry.workingMode !== 'monitoring') {
      return true
    }
  }
  return false
}

export function enterXtBulkCloseForWorktree(
  worktreeId: string,
  options?: { initialTabId?: string; executionHostId?: ExecutionHostId }
): void {
  const closable = resolveClosableTabIdsForWorktree(worktreeId)
  if (closable.length === 0) {
    toast.info('当前工作区没有可关闭的会话')
    return
  }
  expandWorktreeAgentList(worktreeId, options?.executionHostId)
  const initialSet =
    options?.initialTabId && closable.includes(options.initialTabId)
      ? new Set([options.initialTabId])
      : new Set<string>()
  state = {
    activeWorktreeIds: new Set([worktreeId]),
    primaryWorktreeId: worktreeId,
    selectedTabIds: initialSet,
    lastToggledTabId: options?.initialTabId ?? null
  }
  emit()
}

export function enterXtBulkCloseForRepo(
  repoId: string,
  hostRepos?: ReadonlyMap<string, Repo>
): void {
  const appState = useAppStore.getState()
  const repoIds = new Set<string>([repoId])
  if (hostRepos) {
    for (const entry of hostRepos.values()) {
      repoIds.add(entry.id)
    }
  }

  const candidateWorktrees: { id: string; hostId?: ExecutionHostId }[] = []
  const seen = new Set<string>()
  for (const id of repoIds) {
    for (const wt of appState.worktreesByRepo[id] ?? []) {
      if (!seen.has(wt.id)) {
        seen.add(wt.id)
        const repo = appState.repos.find((entry) => entry.id === wt.repoId)
        candidateWorktrees.push({
          id: wt.id,
          hostId: repo?.executionHostId as ExecutionHostId | undefined
        })
      }
    }
  }
  for (const folder of appState.folderWorkspaces) {
    if (
      (folder.projectId && repoIds.has(folder.projectId)) ||
      repoIds.has(folder.id) ||
      repoIds.has(folderWorkspaceKey(folder.id))
    ) {
      const key = folderWorkspaceKey(folder.id)
      if (!seen.has(key)) {
        seen.add(key)
        candidateWorktrees.push({
          id: key,
          hostId: folder.executionHostId as ExecutionHostId | undefined
        })
      }
    }
  }

  const withSessions = candidateWorktrees.filter(
    (entry) => resolveClosableTabIdsForWorktree(entry.id).length > 0
  )
  if (withSessions.length === 0) {
    toast.info('当前项目没有可关闭的会话')
    return
  }

  for (const entry of withSessions) {
    expandWorktreeAgentList(entry.id, entry.hostId)
  }
  state = {
    activeWorktreeIds: new Set(withSessions.map((entry) => entry.id)),
    primaryWorktreeId: withSessions[0].id,
    selectedTabIds: new Set(),
    lastToggledTabId: null
  }
  emit()
}

export function toggleXtBulkCloseTab(tabId: string, shiftKey: boolean): void {
  if (state.activeWorktreeIds.size === 0) {
    return
  }
  const ordered = getOrderedClosableTabIds(state.activeWorktreeIds)
  const next = new Set(state.selectedTabIds)

  if (shiftKey && state.lastToggledTabId && state.lastToggledTabId !== tabId) {
    const startIdx = ordered.indexOf(state.lastToggledTabId)
    const endIdx = ordered.indexOf(tabId)
    if (startIdx !== -1 && endIdx !== -1) {
      const [from, to] = startIdx < endIdx ? [startIdx, endIdx] : [endIdx, startIdx]
      const shouldSelect = !next.has(tabId)
      for (let idx = from; idx <= to; idx += 1) {
        if (shouldSelect) {
          next.add(ordered[idx])
        } else {
          next.delete(ordered[idx])
        }
      }
      state = { ...state, selectedTabIds: next, lastToggledTabId: tabId }
      emit()
      return
    }
  }

  if (next.has(tabId)) {
    next.delete(tabId)
  } else {
    next.add(tabId)
  }
  state = { ...state, selectedTabIds: next, lastToggledTabId: tabId }
  emit()
}

export function selectAllNonWorkingXtBulkCloseTabs(): void {
  if (state.activeWorktreeIds.size === 0) {
    return
  }
  const nonWorking: string[] = []
  for (const worktreeId of state.activeWorktreeIds) {
    for (const tabId of resolveClosableTabIdsForWorktree(worktreeId)) {
      if (!isTabWorkingInSidebar(worktreeId, tabId)) {
        nonWorking.push(tabId)
      }
    }
  }
  const allAlreadySelected =
    nonWorking.length > 0 && nonWorking.every((tabId) => state.selectedTabIds.has(tabId))
  state = {
    ...state,
    selectedTabIds: allAlreadySelected ? new Set() : new Set(nonWorking),
    lastToggledTabId: null
  }
  emit()
}

export function invertXtBulkCloseTabs(): void {
  if (state.activeWorktreeIds.size === 0) {
    return
  }
  const ordered = getOrderedClosableTabIds(state.activeWorktreeIds)
  const next = new Set<string>()
  for (const tabId of ordered) {
    if (!state.selectedTabIds.has(tabId)) {
      next.add(tabId)
    }
  }
  state = { ...state, selectedTabIds: next, lastToggledTabId: null }
  emit()
}

export function exitXtBulkClose(): void {
  if (state === INITIAL_STATE) {
    return
  }
  state = INITIAL_STATE
  emit()
}

export function useXtBulkCloseSnapshot(): XtSidebarBulkCloseState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export function useXtBulkCloseRowState(
  worktreeId: string,
  tabId: string
): { active: boolean; selected: boolean } {
  const snapshot = useXtBulkCloseSnapshot()
  const active = snapshot.activeWorktreeIds.has(worktreeId)
  return {
    active,
    selected: active && snapshot.selectedTabIds.has(tabId)
  }
}

import { describe, expect, it } from 'vitest'
import { chatPaneKey } from '../../../../../shared/agent-session/view/chat-pane-address'
import type { AgentStatusEntry } from '../../../../../shared/agent-status/contracts/agent-status-types'
import type { Tab } from '../../../../../shared/workspace-layout/tab-groups/tab-types'
import { collectXtSessions } from './xt-session-aggregator'
import { formatXtWorkspaceScopeLabel } from './xt-session-ranking'

function makeTab(
  partial: Partial<Tab> & Pick<Tab, 'id' | 'entityId' | 'worktreeId' | 'label'>
): Tab {
  return {
    groupId: 'g-1',
    contentType: 'agent-session',
    customLabel: null,
    color: null,
    sortOrder: 0,
    createdAt: 1_000,
    ...partial
  }
}

function makeStatus(
  state: AgentStatusEntry['state'],
  updatedAt: number,
  extra?: Partial<AgentStatusEntry>
): AgentStatusEntry {
  return {
    paneKey: 'test-pane',
    state,
    prompt: '',
    updatedAt,
    stateStartedAt: updatedAt - 10_000,
    ...extra
  } as AgentStatusEntry
}

describe('collectXtSessions', () => {
  it('prioritizes waiting before working in pinned, respects bot/remote filters, and merges closed visit history', () => {
    const statusMap = new Map<string, AgentStatusEntry>([
      [chatPaneKey('sess-work'), makeStatus('working', 20_000, { turnStartedAt: 15_000 })],
      [chatPaneKey('sess-wait'), makeStatus('waiting', 18_000)],
      [
        chatPaneKey('sess-done'),
        makeStatus('done', 16_000, { turnStartedAt: 10_000, turnEndedAt: 16_000 })
      ]
    ])

    const view = collectXtSessions({
      unifiedTabsByWorktree: {
        'wt-local': [
          makeTab({
            id: 't-work',
            entityId: 'sess-work',
            worktreeId: 'wt-local',
            label: 'Working'
          }),
          makeTab({ id: 't-wait', entityId: 'sess-wait', worktreeId: 'wt-local', label: 'Waiting' })
        ],
        'folder:bot-home': [
          makeTab({
            id: 't-bot',
            entityId: 'sess-bot',
            worktreeId: 'folder:bot-home',
            label: 'Bot Chat'
          })
        ],
        'wt-remote': [
          makeTab({
            id: 't-remote',
            entityId: 'sess-done',
            worktreeId: 'wt-remote',
            label: 'Remote Done',
            executionHostId: 'runtime:8845H'
          })
        ]
      },
      agentStatusByPaneKey: statusMap,
      repos: [
        { id: 'r1', path: '/local', displayName: 'LocalRepo' } as never,
        {
          id: 'r2',
          path: '/remote',
          displayName: 'RemoteRepo',
          executionHostId: 'runtime:8845H'
        } as never
      ],
      worktreesByRepo: {
        r1: [
          {
            id: 'wt-local',
            repoId: 'r1',
            path: '/local',
            branch: 'main',
            displayName: 'main'
          } as never
        ],
        r2: [
          {
            id: 'wt-remote',
            repoId: 'r2',
            path: '/remote',
            branch: 'dev',
            displayName: 'dev'
          } as never
        ]
      },
      folderWorkspaces: [],
      bots: [
        { id: 'bot-1', name: 'MyBot', hostId: 'local', folderWorkspaceId: 'bot-home' } as never
      ],
      activeWorktreeId: 'wt-local',
      activeTabId: 't-work',
      recentSessions: [
        {
          id: 'sess-closed',
          workspaceId: 'wt-local',
          title: 'Closed Recent',
          visitedAt: 30_000
        }
      ],
      settings: {
        limit: 10,
        mode: 'visit',
        includeBots: false,
        includeRemote: true,
        polishStyle: 'concise',
        contextMode: 'recent_3'
      },
      now: 25_000
    })

    expect(view.activeSession?.id).toBe('sess-work')
    expect(view.pinnedItems.map((item) => item.id)).toEqual(['sess-wait', 'sess-work'])
    expect(view.pinnedItems[1]?.durationMs).toBe(10_000)

    const historyIds = view.historyGroups.flatMap((group) => group.items.map((item) => item.id))
    expect(historyIds).toEqual(['sess-closed'])
    expect(historyIds).not.toContain('sess-bot')
  })

  it('prefers structured chat savedName over status prompt and maps remote runtime UUID to environment name', () => {
    const remoteTab = makeTab({
      id: 't-remote-chat',
      entityId: 'sess-pinshot',
      worktreeId: 'wt-remote',
      label: '',
      executionHostId: 'runtime:7c37c21f-b033-4b7c-953c-a40c11585229'
    })
    const statusMap = new Map<string, AgentStatusEntry>([
      [
        chatPaneKey('sess-pinshot'),
        makeStatus('done', 20_000, {
          prompt: '帮我把这次修复的代码提交并推送',
          turnStartedAt: 10_000,
          turnEndedAt: 20_000
        })
      ]
    ])
    const chatNames = new Map([
      [
        remoteTab,
        {
          owner: 'runtime:7c37c21f-b033-4b7c-953c-a40c11585229' as const,
          sessionId: 'sess-pinshot',
          savedName: 'pinshot 这个程序 截图工具修复'
        }
      ]
    ])

    const view = collectXtSessions({
      unifiedTabsByWorktree: {
        'wt-remote': [remoteTab]
      },
      agentStatusByPaneKey: statusMap,
      repos: [],
      worktreesByRepo: {},
      folderWorkspaces: [
        {
          id: 'atemp',
          name: 'aTempKong',
          folderPath: '/Users/xutao/aTempKong',
          executionHostId: 'runtime:7c37c21f-b033-4b7c-953c-a40c11585229'
        } as never
      ],
      bots: [],
      runtimeEnvironments: [
        {
          id: '7c37c21f-b033-4b7c-953c-a40c11585229',
          name: 'macpro'
        }
      ],
      chatNames,
      activeWorktreeId: 'wt-remote',
      activeTabId: 't-remote-chat',
      recentSessions: [],
      settings: {
        limit: 10,
        mode: 'done',
        includeBots: false,
        includeRemote: true,
        polishStyle: 'concise',
        contextMode: 'recent_3'
      },
      now: 25_000
    })

    expect(view.activeSession?.title).toBe('pinshot 这个程序 截图工具修复')
    expect(view.activeSession?.hostLabel).toBe('macpro')
    expect(view.historyGroups[0]?.hostLabel).toBe('macpro')
    expect(view.historyGroups[0]?.items[0]?.title).toBe('pinshot 这个程序 截图工具修复')
  })

  it('excludes monitoring-only background tasks from pinned running sessions and marks them done with hasBackgroundTask', () => {
    const statusMap = new Map<string, AgentStatusEntry>([
      [
        chatPaneKey('sess-bg-only'),
        makeStatus('working', 22_000, {
          workingMode: 'monitoring',
          turnStartedAt: 10_000,
          mainAgent: { state: 'done', stateStartedAt: 17_000 }
        })
      ],
      [
        chatPaneKey('sess-subagent'),
        makeStatus('working', 21_000, {
          turnStartedAt: 12_000,
          mainAgent: { state: 'done', stateStartedAt: 16_000 }
        })
      ],
      [chatPaneKey('sess-wait'), makeStatus('waiting', 20_000)]
    ])

    const view = collectXtSessions({
      unifiedTabsByWorktree: {
        'wt-local': [
          makeTab({
            id: 't-bg',
            entityId: 'sess-bg-only',
            worktreeId: 'wt-local',
            label: 'Dev Server Chat'
          }),
          makeTab({
            id: 't-sub',
            entityId: 'sess-subagent',
            worktreeId: 'wt-local',
            label: 'Subagent Chat'
          }),
          makeTab({
            id: 't-wait',
            entityId: 'sess-wait',
            worktreeId: 'wt-local',
            label: 'Waiting Chat'
          })
        ]
      },
      agentStatusByPaneKey: statusMap,
      repos: [{ id: 'r1', path: '/local', displayName: 'LocalRepo' } as never],
      worktreesByRepo: {
        r1: [{ id: 'wt-local', repoId: 'r1', path: '/local', branch: 'main' } as never]
      },
      folderWorkspaces: [],
      bots: [],
      activeWorktreeId: 'wt-local',
      activeTabId: 't-bg',
      recentSessions: [],
      settings: {
        limit: 10,
        mode: 'done',
        includeBots: false,
        includeRemote: true,
        polishStyle: 'concise',
        contextMode: 'recent_3'
      },
      now: 25_000
    })

    expect(view.pinnedItems.map((item) => item.id)).toEqual(['sess-wait', 'sess-subagent'])
    expect(view.pinnedItems.every((item) => item.hasBackgroundTask === false)).toBe(true)

    expect(view.activeSession?.id).toBe('sess-bg-only')
    expect(view.activeSession?.status).toBe('done')
    expect(view.activeSession?.hasBackgroundTask).toBe(true)
    expect(view.activeSession?.completedAt).toBe(17_000)
    expect(view.activeSession?.durationMs).toBe(7_000)

    const historyItems = view.historyGroups.flatMap((group) => group.items)
    expect(historyItems.map((item) => item.id)).toEqual(['sess-bg-only'])
    expect(historyItems[0]?.hasBackgroundTask).toBe(true)
  })

  it('keeps pinned working sessions in stable sidebar order when updatedAt alternates', () => {
    const baseInputs = {
      unifiedTabsByWorktree: {
        'wt-local': [
          makeTab({
            id: 't-a',
            entityId: 'sess-a',
            worktreeId: 'wt-local',
            label: 'First Working',
            sortOrder: 0
          }),
          makeTab({
            id: 't-b',
            entityId: 'sess-b',
            worktreeId: 'wt-local',
            label: 'Second Working',
            sortOrder: 1
          })
        ]
      },
      repos: [{ id: 'r1', path: '/local', displayName: 'LocalRepo' } as never],
      worktreesByRepo: {
        r1: [{ id: 'wt-local', repoId: 'r1', path: '/local', branch: 'main' } as never]
      },
      folderWorkspaces: [],
      bots: [],
      activeWorktreeId: 'wt-local',
      activeTabId: 't-a',
      recentSessions: [],
      settings: {
        limit: 10,
        mode: 'done' as const,
        includeBots: false,
        includeRemote: true,
        polishStyle: 'concise' as const,
        contextMode: 'recent_3' as const
      },
      now: 30_000
    }

    const view1 = collectXtSessions({
      ...baseInputs,
      agentStatusByPaneKey: new Map<string, AgentStatusEntry>([
        [chatPaneKey('sess-a'), makeStatus('working', 20_000)],
        [chatPaneKey('sess-b'), makeStatus('working', 25_000)]
      ])
    })
    const view2 = collectXtSessions({
      ...baseInputs,
      agentStatusByPaneKey: new Map<string, AgentStatusEntry>([
        [chatPaneKey('sess-a'), makeStatus('working', 28_000)],
        [chatPaneKey('sess-b'), makeStatus('working', 25_000)]
      ])
    })

    expect(view1.pinnedItems.map((item) => item.id)).toEqual(['sess-a', 'sess-b'])
    expect(view2.pinnedItems.map((item) => item.id)).toEqual(['sess-a', 'sess-b'])
    expect(view1.pinnedItems[0]?.isActive).toBe(true)
    expect(view2.pinnedItems[0]?.isActive).toBe(true)
  })

  it('formats local and remote workspace scope labels consistently', () => {
    expect(
      formatXtWorkspaceScopeLabel({
        isRemote: false,
        hostLabel: null,
        label: 'orca · mac-pure-orca'
      })
    ).toBe('本地 · orca · mac-pure-orca')
    expect(
      formatXtWorkspaceScopeLabel({
        isRemote: false,
        hostLabel: null,
        label: 'Bots'
      })
    ).toBe('本地 · Bots')
    expect(
      formatXtWorkspaceScopeLabel({
        isRemote: true,
        hostLabel: '8845H',
        label: 'orca · mac-pure-orca'
      })
    ).toBe('远程 · 8845H · orca · mac-pure-orca')
    expect(
      formatXtWorkspaceScopeLabel({
        isRemote: true,
        hostLabel: null,
        label: 'orca · mac-pure-orca'
      })
    ).toBe('远程 · orca · mac-pure-orca')
  })
})

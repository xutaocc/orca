import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useState } from 'react'
import { openXtSession } from './navigation/xt-session-navigation'
import {
  readXtRecentSessions,
  rememberXtSession,
  type XtRecentSession
} from './history/xt-session-history'
import { openBotHomeTab } from '@/lib/bot-home-open'
import { readBots } from '@/lib/bot-catalog'

export function XtSessionToolsPanel(): React.JSX.Element {
  const workspaceId = useAppStoreKey('activeWorktreeId')
  const activeTabId = useAppStoreKey('activeTabId')
  const unifiedTabsByWorktree = useAppStoreKey('unifiedTabsByWorktree')
  const bots = readBots().slice(0, 20)
  const [recent, setRecent] = useState<XtRecentSession[]>(readXtRecentSessions)
  const activate = (sessionId: string, title: string): void => {
    if (!workspaceId) {
      return
    }
    const result = openXtSession({ workspaceId, sessionId, title })
    if (result.opened) {
      setRecent(rememberXtSession({ id: sessionId, workspaceId, title }))
    }
  }
  const sessions =
    (workspaceId ? unifiedTabsByWorktree[workspaceId] : [])
      ?.filter((tab) => tab.contentType === 'agent-session')
      .map((tab) => ({
        id: tab.entityId,
        title: tab.title || '未命名会话',
        active: tab.id === activeTabId
      })) ?? []
  return (
    <section
      className="scrollbar-sleek flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-3"
      data-xt-session-tools
    >
      <header>
        <h2 className="text-sm font-semibold">XT 会话工具</h2>
        <p className="text-xs text-muted-foreground">原生会话导航和历史记录</p>
      </header>
      <div className="rounded-md border p-3 text-xs text-muted-foreground">
        当前工作区：{workspaceId ?? '无'}
        <br />
        当前标签：{activeTabId ?? '无'}
      </div>
      <button
        type="button"
        className="rounded-md border px-3 py-2 text-left text-sm hover:bg-muted"
        onClick={() => {
          if (workspaceId && activeTabId) {
            openXtSession({ workspaceId, sessionId: activeTabId })
          }
        }}
      >
        激活当前会话
      </button>
      <div className="flex flex-col gap-1">
        <h3 className="text-xs font-medium text-muted-foreground">当前工作区会话</h3>
        {sessions.length ? (
          sessions.map((session) => (
            <button
              key={session.id}
              type="button"
              className={`rounded-md border px-3 py-2 text-left text-sm ${session.active ? 'bg-muted' : 'hover:bg-muted'}`}
              onClick={() => {
                if (workspaceId) {
                  activate(session.id, session.title)
                }
              }}
            >
              <span className="block truncate">{session.title}</span>
              <span className="block truncate text-xs text-muted-foreground">{session.id}</span>
            </button>
          ))
        ) : (
          <p className="text-xs text-muted-foreground">当前工作区暂无可激活会话</p>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <h3 className="text-xs font-medium text-muted-foreground">最近访问</h3>
        {recent.length ? (
          recent.map((session) => (
            <button
              key={`${session.workspaceId}:${session.id}`}
              type="button"
              className="rounded-md border px-3 py-2 text-left text-sm hover:bg-muted"
              onClick={() => activate(session.id, session.title)}
            >
              <span className="block truncate">{session.title}</span>
              <span className="block text-xs text-muted-foreground">
                {new Date(session.visitedAt).toLocaleString()}
              </span>
            </button>
          ))
        ) : (
          <p className="text-xs text-muted-foreground">暂无最近访问会话</p>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <h3 className="text-xs font-medium text-muted-foreground">Bot 会话</h3>
        {bots.map((bot) => (
          <button
            key={`${bot.hostId}:${bot.id}`}
            type="button"
            className="rounded-md border px-3 py-2 text-left text-sm hover:bg-muted"
            onClick={() => void openBotHomeTab(bot)}
          >
            {bot.name}
          </button>
        ))}
      </div>
    </section>
  )
}

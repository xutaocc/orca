import { useAppStoreKey } from '@/store/use-app-store-keys'
import { openXtSession } from './navigation/xt-session-navigation'

export function XtSessionToolsPanel(): React.JSX.Element {
  const workspaceId = useAppStoreKey('activeWorktreeId')
  const activeTabId = useAppStoreKey('activeTabId')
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
    </section>
  )
}

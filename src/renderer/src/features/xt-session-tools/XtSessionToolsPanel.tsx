import { useState } from 'react'
import { XtActiveHeader } from './components/XtActiveHeader'
import { XtModeControls } from './components/XtModeControls'
import { XtResultPopover } from './components/XtResultPopover'
import { XtSessionRow } from './components/XtSessionRow'
import { XtSettingsPanel } from './components/XtSettingsPanel'
import './components/xt-theme.css'
import { useXtQuickActions } from './hooks/use-xt-quick-actions'
import { useXtSessions } from './hooks/use-xt-sessions'
import { formatXtWorkspaceScopeLabel } from './model/xt-session-ranking'

export function XtSessionToolsPanel(): React.JSX.Element {
  const {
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
  } = useXtSessions()

  const [settingsOpen, setSettingsOpen] = useState(false)
  const quickActions = useXtQuickActions(view.activeSession, settings)

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      <section
        className="scrollbar-sleek flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-3"
        data-xt-session-tools
      >
        <XtActiveHeader
          activeSession={view.activeSession}
          runningMode={quickActions.runningMode}
          settingsOpen={settingsOpen}
          onRunAction={(mode) => {
            setSettingsOpen(false)
            void quickActions.runAction(mode)
          }}
          onToggleSettings={() => {
            setSettingsOpen((prev) => !prev)
          }}
          onRefresh={refreshNow}
          onFocusActive={() => {
            if (view.activeSession) {
              void openItem(view.activeSession)
            }
          }}
        />

        {quickActions.status ? (
          <div
            className={`xt-drawer flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-2xs ${
              quickActions.status.kind === 'error'
                ? 'border-destructive/40 bg-destructive/10 text-destructive'
                : 'border-border bg-muted/40 text-muted-foreground'
            }`}
          >
            <span className="min-w-0 flex-1 break-words">{quickActions.status.text}</span>
            <div className="flex shrink-0 items-center gap-1.5">
              {quickActions.status.onUndo && quickActions.status.undoLabel ? (
                <button
                  type="button"
                  onClick={quickActions.status.onUndo}
                  className="xt-pill rounded border border-border px-1.5 py-0.5 text-2xs font-medium text-foreground hover:bg-muted"
                >
                  {quickActions.status.undoLabel}
                </button>
              ) : null}
              {quickActions.status.retryMode ? (
                <button
                  type="button"
                  onClick={() => {
                    const mode = quickActions.status?.retryMode
                    if (mode) {
                      void quickActions.runAction(mode)
                    }
                  }}
                  className="xt-pill rounded border border-border px-1.5 py-0.5 text-2xs font-medium text-foreground hover:bg-muted"
                >
                  重试
                </button>
              ) : null}
              <button
                type="button"
                onClick={quickActions.clearStatus}
                className="shrink-0 text-muted-foreground hover:text-foreground"
              >
                关闭
              </button>
            </div>
          </div>
        ) : null}

        {navError ? (
          <div className="flex items-center justify-between gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-2.5 py-1.5 text-2xs text-destructive">
            <span>{navError}</span>
            <button type="button" onClick={clearNavError} className="shrink-0 underline">
              关闭
            </button>
          </div>
        ) : null}

        {settingsOpen ? (
          <XtSettingsPanel
            settings={settings}
            botCount={bots.length}
            onUpdate={updateSettings}
            onClose={() => setSettingsOpen(false)}
          />
        ) : null}

        <XtModeControls
          settings={settings}
          shownCount={view.shownCount}
          onChangeMode={(mode) => updateSettings({ mode })}
          onChangeLimit={(limit) => updateSettings({ limit })}
          onClearVisitHistory={clearVisitHistory}
        />

        {view.pinnedItems.length > 0 ? (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-2xs font-medium text-muted-foreground">
              <span>待处理 / 执行中</span>
              <span>{view.pinnedItems.length}</span>
            </div>
            <div className="flex flex-col gap-1">
              {view.pinnedItems.map((item) => (
                <XtSessionRow
                  key={`pinned:${item.workspaceId}:${item.id}`}
                  item={item}
                  mode={settings.mode}
                  now={now}
                  showWorkspace
                  onOpen={(target) => void openItem(target)}
                />
              ))}
            </div>
          </div>
        ) : null}

        <div className="flex flex-col gap-3">
          {view.historyGroups.length > 0 ? (
            view.historyGroups.map((group) => (
              <div key={group.key} className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2 text-2xs font-medium text-muted-foreground">
                  <span className="truncate">
                    {formatXtWorkspaceScopeLabel({
                      isRemote: group.isRemote,
                      hostLabel: group.hostLabel,
                      label: group.label
                    })}
                  </span>
                  <span className="shrink-0">{group.items.length}</span>
                </div>
                <div className="xt-group-box overflow-hidden rounded-lg border border-border/80 bg-background">
                  {group.items.map((item) => (
                    <XtSessionRow
                      key={`${group.key}:${item.id}`}
                      item={item}
                      mode={settings.mode}
                      now={now}
                      grouped
                      onOpen={(target) => void openItem(target)}
                    />
                  ))}
                </div>
              </div>
            ))
          ) : (
            <div className="rounded-md border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
              {settings.mode === 'done'
                ? '暂无已完成会话记录'
                : settings.mode === 'visit'
                  ? '暂无最近访问记录，在左侧切换任意会话会自动收录'
                  : '暂无可展示会话'}
            </div>
          )}
        </div>
      </section>

      {quickActions.resultPopup ? (
        <XtResultPopover
          popup={quickActions.resultPopup}
          onChangeText={quickActions.updateResultPopupText}
          onClose={quickActions.closeResultPopup}
          onCopyAndClose={() => void quickActions.copyAndCloseResultPopup()}
        />
      ) : null}
    </div>
  )
}

export default XtSessionToolsPanel

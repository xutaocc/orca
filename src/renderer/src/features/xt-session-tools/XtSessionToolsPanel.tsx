import { useState } from 'react'
import { openBotHomeTab } from '@/lib/bot-home-open'
import { XtActiveHeader, type XtActiveToolMode } from './components/XtActiveHeader'
import { XtModeControls } from './components/XtModeControls'
import { XtQuickToolsDrawer } from './components/XtQuickToolsDrawer'
import { XtSessionRow } from './components/XtSessionRow'
import { XtSettingsPanel } from './components/XtSettingsPanel'
import { useXtSessions } from './hooks/use-xt-sessions'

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

  const [activeTool, setActiveTool] = useState<XtActiveToolMode>('none')
  const [settingsOpen, setSettingsOpen] = useState(false)

  return (
    <section
      className="scrollbar-sleek flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-3"
      data-xt-session-tools
    >
      <XtActiveHeader
        activeSession={view.activeSession}
        activeTool={activeTool}
        settingsOpen={settingsOpen}
        onSelectTool={(tool) => {
          setActiveTool(tool)
          if (tool !== 'none') {
            setSettingsOpen(false)
          }
        }}
        onToggleSettings={() => {
          setSettingsOpen((prev) => !prev)
          setActiveTool('none')
        }}
        onRefresh={refreshNow}
        onFocusActive={() => {
          if (view.activeSession) {
            void openItem(view.activeSession)
          }
        }}
      />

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

      {activeTool !== 'none' ? (
        <XtQuickToolsDrawer
          mode={activeTool}
          activeSession={view.activeSession}
          polishStyle={settings.polishStyle}
          contextMode={settings.contextMode}
          onChangePolishStyle={(polishStyle) => updateSettings({ polishStyle })}
          onClose={() => setActiveTool('none')}
        />
      ) : null}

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
                now={now}
                showWorkspace
                onOpen={(target) => void openItem(target)}
              />
            ))}
          </div>
        </div>
      ) : null}

      <XtModeControls
        settings={settings}
        shownCount={view.shownCount}
        onChangeMode={(mode) => updateSettings({ mode })}
        onChangeLimit={(limit) => updateSettings({ limit })}
        onClearVisitHistory={clearVisitHistory}
      />

      <div className="flex flex-col gap-3">
        {view.historyGroups.length > 0 ? (
          view.historyGroups.map((group) => (
            <div key={group.key} className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2 text-2xs font-medium text-muted-foreground">
                <span className="truncate">
                  {group.isRemote && group.hostLabel
                    ? `远程 · ${group.hostLabel} · ${group.label}`
                    : group.label}
                </span>
                <span className="shrink-0">{group.items.length}</span>
              </div>
              <div className="flex flex-col gap-1">
                {group.items.map((item, index) => (
                  <XtSessionRow
                    key={`${group.key}:${item.id}`}
                    item={item}
                    rank={index + 1}
                    now={now}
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

      {settings.includeBots && bots.length > 0 ? (
        <div className="flex flex-col gap-1.5 border-t border-border pt-2.5">
          <div className="flex items-center justify-between text-2xs font-medium text-muted-foreground">
            <span>Bot 快捷入口</span>
            <span>{bots.length}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {bots.slice(0, 20).map((bot) => (
              <button
                key={`${bot.hostId}:${bot.id}`}
                type="button"
                className="rounded-md border border-border bg-background px-2 py-1 text-2xs text-foreground transition-colors hover:bg-muted"
                onClick={() => void openBotHomeTab(bot)}
              >
                {bot.name}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  )
}

export default XtSessionToolsPanel

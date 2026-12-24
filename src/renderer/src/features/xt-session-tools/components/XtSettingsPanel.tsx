import { X } from 'lucide-react'
import type { XtContextMode, XtPolishStyle, XtSettings } from '../model/xt-session-target'

type XtSettingsPanelProps = {
  settings: XtSettings
  botCount: number
  onUpdate: (patch: Partial<XtSettings>) => void
  onClose: () => void
}

export function XtSettingsPanel({
  settings,
  botCount,
  onUpdate,
  onClose
}: XtSettingsPanelProps): React.JSX.Element {
  return (
    <div className="flex flex-col gap-2.5 rounded-lg border border-border bg-muted/30 p-2.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold">XT 原生面板设置</span>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label="关闭设置"
        >
          <X className="size-3.5" />
        </button>
      </div>

      <label className="flex flex-col gap-1 rounded-md border border-border bg-background p-2">
        <span className="text-xs font-medium">提示词上下文模式</span>
        <select
          value={settings.contextMode}
          onChange={(event) => onUpdate({ contextMode: event.target.value as XtContextMode })}
          className="rounded border border-border bg-background px-2 py-1 text-xs text-foreground outline-none focus:border-primary"
        >
          <option value="recent_3">参考最近 3 轮</option>
          <option value="recent_5">参考最近 5 轮</option>
          <option value="recent_1">参考最近 1 轮</option>
          <option value="off">仅使用当前草稿（不带历史对话）</option>
        </select>
      </label>

      <label className="flex flex-col gap-1 rounded-md border border-border bg-background p-2">
        <span className="text-xs font-medium">优化提示词风格</span>
        <select
          value={settings.polishStyle}
          onChange={(event) => onUpdate({ polishStyle: event.target.value as XtPolishStyle })}
          className="rounded border border-border bg-background px-2 py-1 text-xs text-foreground outline-none focus:border-primary"
        >
          <option value="concise">简短直接（精炼措辞，突出核心目标）</option>
          <option value="structured">分步说明（按目标、约束、验收组织）</option>
        </select>
      </label>

      <label className="flex cursor-pointer items-start gap-2 rounded-md border border-border bg-background p-2">
        <input
          type="checkbox"
          checked={settings.includeBots}
          onChange={(event) => onUpdate({ includeBots: event.target.checked })}
          className="mt-0.5"
        />
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-medium">支持 Bot 主聊天</span>
          <span className="block text-2xs text-muted-foreground">
            纳入会话记录并使用 Orca 原生 Bot 直达激活（当前已发现 {botCount} 个 Bot）
          </span>
        </span>
      </label>

      <label className="flex cursor-pointer items-start gap-2 rounded-md border border-border bg-background p-2">
        <input
          type="checkbox"
          checked={settings.includeRemote}
          onChange={(event) => onUpdate({ includeRemote: event.target.checked })}
          className="mt-0.5"
        />
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-medium">支持远程会话</span>
          <span className="block text-2xs text-muted-foreground">
            包含已配对远程主机与 SSH 工作区会话，点击直接跨主机激活
          </span>
        </span>
      </label>

      <div className="rounded-md border border-border bg-background px-2 py-1.5 text-2xs text-muted-foreground">
        导航引擎：Orca 进程内原生直达（无需 macOS 辅助功能权限、无需二次 UI 校验）
      </div>
    </div>
  )
}

import { isImeOwnedKeyboardEvent } from '@/lib/text-input/ime/ime-composition-keyboard-event'
import { Check, Copy, Wand2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  buildNextStepPrompt,
  buildPolishedPrompt,
  buildSuggestedSessionTitle,
  renameXtSession
} from '../actions/xt-session-rename'
import type { XtPolishStyle, XtSessionItem } from '../model/xt-session-target'
import type { XtActiveToolMode } from './XtActiveHeader'

type XtQuickToolsDrawerProps = {
  mode: Exclude<XtActiveToolMode, 'none'>
  activeSession: XtSessionItem | null
  polishStyle: XtPolishStyle
  onChangePolishStyle: (style: XtPolishStyle) => void
  onClose: () => void
}

export function XtQuickToolsDrawer({
  mode,
  activeSession,
  polishStyle,
  onChangePolishStyle,
  onClose
}: XtQuickToolsDrawerProps): React.JSX.Element {
  const [titleInput, setTitleInput] = useState(activeSession?.title ?? '')
  const [draft, setDraft] = useState('')
  const [feedback, setFeedback] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    setTitleInput(activeSession?.title ?? '')
    setFeedback(null)
  }, [activeSession?.id, activeSession?.title, mode])

  const copyText = async (text: string): Promise<void> => {
    if (!text.trim()) {
      return
    }
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setFeedback('已复制到剪贴板，可直接粘贴到会话输入框')
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setFeedback('复制失败，请手动选中复制')
    }
  }

  if (mode === 'rename') {
    const suggested = buildSuggestedSessionTitle(activeSession)
    const submitRename = (): void => {
      const result = renameXtSession(activeSession?.tabId, titleInput)
      if (result.ok) {
        setFeedback(`已重命名为「${result.title}」`)
      } else {
        setFeedback(result.error)
      }
    }
    return (
      <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/30 p-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold">重命名当前会话</span>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="关闭重命名面板"
          >
            <X className="size-3.5" />
          </button>
        </div>
        <input
          type="text"
          value={titleInput}
          onChange={(event) => setTitleInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !isImeOwnedKeyboardEvent(event)) {
              submitRename()
            }
          }}
          placeholder="输入新的会话名称"
          className="w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary"
        />
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          {suggested && suggested !== titleInput ? (
            <button
              type="button"
              onClick={() => setTitleInput(suggested)}
              className="flex items-center gap-1 rounded border border-border bg-background px-2 py-1 text-2xs text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Wand2 className="size-3" />
              <span className="max-w-40 truncate">采用建议：{suggested}</span>
            </button>
          ) : (
            <span className="text-2xs text-muted-foreground">直接同步到 Orca 原生标签标题</span>
          )}
          <button
            type="button"
            onClick={submitRename}
            className="rounded-md bg-primary px-2.5 py-1 text-2xs font-medium text-primary-foreground hover:bg-primary/90"
          >
            保存名称
          </button>
        </div>
        {feedback ? <p className="text-2xs text-muted-foreground">{feedback}</p> : null}
      </div>
    )
  }

  const generatedText =
    mode === 'polish'
      ? buildPolishedPrompt(draft, activeSession, polishStyle)
      : buildNextStepPrompt(activeSession)

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/30 p-2.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold">
          {mode === 'polish' ? '提示词结构化整理' : '建议下一步指令模板'}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label="关闭工具面板"
        >
          <X className="size-3.5" />
        </button>
      </div>

      {mode === 'polish' ? (
        <>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onChangePolishStyle('concise')}
              className={`rounded border px-2 py-0.5 text-2xs ${
                polishStyle === 'concise'
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-border bg-background text-muted-foreground'
              }`}
            >
              简短直接
            </button>
            <button
              type="button"
              onClick={() => onChangePolishStyle('structured')}
              className={`rounded border px-2 py-0.5 text-2xs ${
                polishStyle === 'structured'
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-border bg-background text-muted-foreground'
              }`}
            >
              分步说明
            </button>
          </div>
          <textarea
            rows={3}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="输入原始想法，自动整理为带上下文的清晰提示词…"
            className="scrollbar-sleek w-full resize-y overflow-auto rounded-md border border-border bg-background px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary"
          />
        </>
      ) : null}

      {generatedText ? (
        <pre className="scrollbar-sleek max-h-36 overflow-auto whitespace-pre-wrap rounded-md border border-border bg-background p-2 font-sans text-2xs text-foreground">
          {generatedText}
        </pre>
      ) : null}

      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-2xs text-muted-foreground">
          {feedback ?? '一键复制后直接粘贴发送'}
        </span>
        <button
          type="button"
          disabled={!generatedText}
          onClick={() => void copyText(generatedText)}
          className="flex shrink-0 items-center gap-1 rounded-md bg-primary px-2.5 py-1 text-2xs font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
        >
          {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
          <span>{copied ? '已复制' : '复制内容'}</span>
        </button>
      </div>
    </div>
  )
}

import { isImeOwnedKeyboardEvent } from '@/lib/text-input/ime/ime-composition-keyboard-event'
import { ArrowDownToLine, Check, Copy, Loader2, Sparkles, Wand2, X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import {
  fillActiveComposerDraft,
  invokeActiveChatModel,
  readActiveComposerDraft,
  resolveActiveChatModel,
  type XtResolvedChatModel
} from '../actions/xt-active-model-resolver'
import { buildSuggestedSessionTitle, renameXtSession } from '../actions/xt-session-rename'
import { contextModeLabel } from '../actions/xt-session-context-reader'
import type { XtContextMode, XtPolishStyle, XtSessionItem } from '../model/xt-session-target'
import type { XtActiveToolMode } from './XtActiveHeader'

type XtQuickToolsDrawerProps = {
  mode: Exclude<XtActiveToolMode, 'none'>
  activeSession: XtSessionItem | null
  polishStyle: XtPolishStyle
  contextMode: XtContextMode
  onChangePolishStyle: (style: XtPolishStyle) => void
  onClose: () => void
}

export function XtQuickToolsDrawer({
  mode,
  activeSession,
  polishStyle,
  contextMode,
  onChangePolishStyle,
  onClose
}: XtQuickToolsDrawerProps): React.JSX.Element {
  const [titleInput, setTitleInput] = useState(activeSession?.title ?? '')
  const [draft, setDraft] = useState('')
  const [generatedText, setGeneratedText] = useState('')
  const [resolvedModel, setResolvedModel] = useState<XtResolvedChatModel | null>(null)
  const [usedModelLabel, setUsedModelLabel] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    setTitleInput(activeSession?.title ?? '')
    setGeneratedText('')
    setUsedModelLabel(null)
    setFeedback(null)
    if (mode === 'polish' && activeSession) {
      const composerText = readActiveComposerDraft(activeSession)
      if (composerText) {
        setDraft(composerText)
      }
    }
  }, [activeSession, mode])

  useEffect(() => {
    let cancelled = false
    void resolveActiveChatModel(activeSession).then((resolved) => {
      if (!cancelled) {
        setResolvedModel(resolved)
      }
    })
    return () => {
      cancelled = true
    }
  }, [activeSession])

  const runModel = useCallback(
    async (targetMode: 'polish' | 'suggest' | 'rename'): Promise<void> => {
      setLoading(true)
      setFeedback(null)
      try {
        const latestModel = await resolveActiveChatModel(activeSession)
        setResolvedModel(latestModel)
        const result = await invokeActiveChatModel({
          mode: targetMode,
          session: activeSession,
          resolvedModel: latestModel,
          draft,
          polishStyle,
          contextMode
        })
        if (!result.ok) {
          setFeedback(result.error)
          return
        }
        const modelTag = result.fallbackUsed
          ? `${result.agentId} · ${result.model}（默认回退）`
          : `${result.agentId} · ${result.model}`
        const turnNote =
          result.contextTurnCount && result.contextTurnCount > 0
            ? ` · 带 ${result.contextTurnCount} 轮对话`
            : ''
        setUsedModelLabel(modelTag)
        if (targetMode === 'rename') {
          setTitleInput(result.text)
          setFeedback(`已由 ${modelTag}${turnNote} 生成标题，确认后点击保存`)
        } else {
          setGeneratedText(result.text)
          setFeedback(`已由 ${modelTag}${turnNote} 生成`)
        }
      } catch (error) {
        setFeedback(error instanceof Error ? error.message : '调用当前模型失败')
      } finally {
        setLoading(false)
      }
    },
    [activeSession, contextMode, draft, polishStyle]
  )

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

  const activeModelSummary =
    resolvedModel?.agentId || resolvedModel?.model
      ? [resolvedModel.agentId, resolvedModel.model].filter(Boolean).join(' · ')
      : '将使用 Orca 默认模型'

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
        <div className="text-2xs text-muted-foreground">当前模型：{activeModelSummary}</div>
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
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              disabled={loading}
              onClick={() => void runModel('rename')}
              className="flex items-center gap-1 rounded border border-border bg-background px-2 py-1 text-2xs text-foreground hover:bg-muted disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="size-3 animate-spin" />
              ) : (
                <Sparkles className="size-3" />
              )}
              <span>AI 生成</span>
            </button>
            {suggested && suggested !== titleInput ? (
              <button
                type="button"
                onClick={() => setTitleInput(suggested)}
                className="flex items-center gap-1 rounded border border-border bg-background px-2 py-1 text-2xs text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <Wand2 className="size-3" />
                <span className="max-w-28 truncate">{suggested}</span>
              </button>
            ) : null}
          </div>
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

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/30 p-2.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold">
          {mode === 'polish' ? '优化提示词' : '建议下一步'}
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

      <div className="flex items-center justify-between gap-2 text-2xs text-muted-foreground">
        <span className="truncate">当前激活模型：{usedModelLabel ?? activeModelSummary}</span>
        <span className="shrink-0">{contextModeLabel(contextMode)}</span>
      </div>

      {mode === 'polish' ? (
        <>
          <div className="flex items-center justify-between gap-1.5">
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
            <button
              type="button"
              onClick={() => {
                const composerText = readActiveComposerDraft(activeSession)
                if (composerText) {
                  setDraft(composerText)
                  setFeedback('已读取当前聊天框草稿')
                } else {
                  setFeedback('当前聊天框暂无草稿内容')
                }
              }}
              className="text-2xs text-muted-foreground hover:text-foreground"
            >
              读取聊天框
            </button>
          </div>
          <textarea
            rows={3}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="输入或从聊天框读取原始想法，点击下方使用当前会话模型优化…"
            className="scrollbar-sleek w-full resize-y overflow-auto rounded-md border border-border bg-background px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary"
          />
        </>
      ) : null}

      <button
        type="button"
        disabled={loading || (mode === 'polish' && !draft.trim())}
        onClick={() => void runModel(mode)}
        className="flex items-center justify-center gap-1.5 rounded-md bg-primary px-2.5 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
      >
        {loading ? (
          <Loader2 className="size-3.5 animate-spin" />
        ) : (
          <Sparkles className="size-3.5" />
        )}
        <span>
          {loading
            ? '正在调用当前会话模型…'
            : mode === 'polish'
              ? '调用当前模型优化'
              : '调用当前模型生成下一步'}
        </span>
      </button>

      {generatedText ? (
        <pre className="scrollbar-sleek max-h-40 overflow-auto whitespace-pre-wrap rounded-md border border-border bg-background p-2 font-sans text-2xs text-foreground">
          {generatedText}
        </pre>
      ) : null}

      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-2xs text-muted-foreground">
          {feedback ?? '生成后可一键填入当前聊天框或复制'}
        </span>
        {generatedText ? (
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => {
                const filled = fillActiveComposerDraft(activeSession, generatedText)
                setFeedback(filled ? '已填入当前聊天输入框' : '未定位到当前聊天输入框，请使用复制')
              }}
              className="flex items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-2xs font-medium text-foreground hover:bg-muted"
            >
              <ArrowDownToLine className="size-3" />
              <span>填入聊天框</span>
            </button>
            <button
              type="button"
              onClick={() => void copyText(generatedText)}
              className="flex items-center gap-1 rounded-md bg-primary px-2 py-1 text-2xs font-medium text-primary-foreground hover:bg-primary/90"
            >
              {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
              <span>{copied ? '已复制' : '复制'}</span>
            </button>
          </div>
        ) : null}
      </div>
    </div>
  )
}

import { useCallback, useState } from 'react'
import {
  invokeActiveChatModel,
  readActiveComposerDraft
} from '../actions/xt-active-model-resolver'
import { renameXtSession } from '../actions/xt-session-rename'
import type { XtSessionItem, XtSettings } from '../model/xt-session-target'

export type XtQuickActionMode = 'polish' | 'suggest' | 'rename'

export type XtQuickActionPopup = {
  mode: 'polish' | 'suggest'
  title: string
  text: string
  meta: string
  createdAt: number
}

export type XtQuickActionStatus = {
  kind: 'info' | 'success' | 'error'
  text: string
  undoLabel?: string
  onUndo?: () => void
  retryMode?: XtQuickActionMode
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Fall through to legacy execCommand copy.
    }
  }
  if (typeof document !== 'undefined') {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    try {
      return document.execCommand('copy')
    } catch {
      return false
    } finally {
      document.body.removeChild(textarea)
    }
  }
  return false
}

export function useXtQuickActions(
  activeSession: XtSessionItem | null,
  settings: XtSettings
): {
  runningMode: XtQuickActionMode | null
  status: XtQuickActionStatus | null
  resultPopup: XtQuickActionPopup | null
  clearStatus: () => void
  updateResultPopupText: (text: string) => void
  closeResultPopup: () => void
  copyAndCloseResultPopup: () => Promise<void>
  runAction: (mode: XtQuickActionMode) => Promise<void>
} {
  const [runningMode, setRunningMode] = useState<XtQuickActionMode | null>(null)
  const [status, setStatus] = useState<XtQuickActionStatus | null>(null)
  const [resultPopup, setResultPopup] = useState<XtQuickActionPopup | null>(null)

  const runAction = useCallback(
    async (mode: XtQuickActionMode): Promise<void> => {
      if (runningMode) {
        return
      }
      const targetSession = activeSession
      if (!targetSession) {
        setStatus({ kind: 'error', text: '请先在左侧选中一个聊天会话' })
        return
      }
      if (mode === 'rename' && !targetSession.tabId) {
        setStatus({ kind: 'error', text: '当前会话未在标签页中打开，无法直接重命名' })
        return
      }

      const rawDraft = mode === 'polish' ? readActiveComposerDraft(targetSession) : ''
      if (mode === 'polish' && !rawDraft) {
        setStatus({ kind: 'error', text: '请先在聊天输入框中输入需要优化的内容' })
        return
      }

      const actionLabel =
        mode === 'polish' ? '优化提示词' : mode === 'suggest' ? '生成下一步建议' : '生成会话标题'
      const effectiveContextMode =
        settings.contextMode === 'none' && (mode === 'polish' || mode === 'suggest')
          ? 'recent_3'
          : settings.contextMode
      setRunningMode(mode)
      setStatus({
        kind: 'info',
        text: `正在使用当前会话模型（最低思考档位）${actionLabel}…`
      })

      try {
        const result = await invokeActiveChatModel({
          mode,
          session: targetSession,
          draft: mode === 'polish' ? rawDraft : undefined,
          polishStyle: settings.polishStyle,
          contextMode: effectiveContextMode
        })

        if (!result.ok) {
          setStatus({
            kind: 'error',
            text: result.error || `${actionLabel}失败`,
            retryMode: mode
          })
          return
        }

        const effortTag = result.thinkingLevel ? ` · ${result.thinkingLevel}` : ''
        const fallbackTag = result.fallbackUsed ? '（默认回退）' : ''
        const modelLabel = `${result.agentId} · ${result.model}${effortTag}${fallbackTag}`
        const turnNote =
          result.contextTurnCount && result.contextTurnCount > 0
            ? ` · 带 ${result.contextTurnCount} 轮上下文`
            : ''

        if (mode === 'rename') {
          const previousTitle = targetSession.title
          const renamed = renameXtSession(targetSession.tabId, result.text)
          if (!renamed.ok) {
            setStatus({ kind: 'error', text: renamed.error, retryMode: mode })
            return
          }
          setStatus({
            kind: 'success',
            text: `已重命名为「${renamed.title}」（${modelLabel}${turnNote}）`,
            undoLabel: '撤销改名',
            onUndo: () => {
              renameXtSession(targetSession.tabId, previousTitle)
              setStatus({ kind: 'info', text: `已恢复原名称「${previousTitle}」` })
            }
          })
          return
        }

        setStatus(null)
        setResultPopup({
          mode,
          title: mode === 'polish' ? '优化后的提示词' : '下一步建议',
          text: result.text,
          meta: `${targetSession.title} · ${modelLabel}${turnNote}`,
          createdAt: Date.now()
        })
      } catch (error) {
        const message =
          error instanceof Error && error.message
            ? error.message
            : `${actionLabel}失败，请确认当前模型 CLI 已登录可用`
        setStatus({ kind: 'error', text: message, retryMode: mode })
      } finally {
        setRunningMode(null)
      }
    },
    [activeSession, runningMode, settings.contextMode, settings.polishStyle]
  )

  const clearStatus = useCallback(() => {
    setStatus(null)
  }, [])

  const updateResultPopupText = useCallback((text: string) => {
    setResultPopup((prev) => (prev ? { ...prev, text } : null))
  }, [])

  const closeResultPopup = useCallback(() => {
    setResultPopup(null)
  }, [])

  const copyAndCloseResultPopup = useCallback(async (): Promise<void> => {
    const text = resultPopup?.text ?? ''
    const copied = text ? await copyTextToClipboard(text) : false
    setResultPopup(null)
    if (copied) {
      setStatus({ kind: 'success', text: '已复制到剪贴板' })
    } else if (text) {
      setStatus({ kind: 'error', text: '复制失败，请重试' })
    }
  }, [resultPopup])

  return {
    runningMode,
    status,
    resultPopup,
    clearStatus,
    updateResultPopupText,
    closeResultPopup,
    copyAndCloseResultPopup,
    runAction
  }
}

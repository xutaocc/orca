import { useCallback, useRef, useState } from 'react'
import { requestNativeChatComposerFocus } from '@/components/native-chat/composer/focus/native-chat-composer-focus-intent'
import {
  fillActiveComposerDraft,
  invokeActiveChatModel,
  readActiveComposerDraft
} from '../actions/xt-active-model-resolver'
import { renameXtSession } from '../actions/xt-session-rename'
import type { XtSessionItem, XtSettings } from '../model/xt-session-target'

export type XtQuickActionMode = 'polish' | 'suggest' | 'rename'

export type XtQuickActionStatus = {
  kind: 'info' | 'success' | 'error'
  text: string
  undoLabel?: string
  onUndo?: () => void
  retryMode?: XtQuickActionMode
}

export function useXtQuickActions(
  activeSession: XtSessionItem | null,
  settings: XtSettings
): {
  runningMode: XtQuickActionMode | null
  status: XtQuickActionStatus | null
  clearStatus: () => void
  runAction: (mode: XtQuickActionMode) => Promise<void>
} {
  const [runningMode, setRunningMode] = useState<XtQuickActionMode | null>(null)
  const [status, setStatus] = useState<XtQuickActionStatus | null>(null)
  const activeSessionIdRef = useRef<string | null>(activeSession?.id ?? null)
  activeSessionIdRef.current = activeSession?.id ?? null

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

      const rawDraft = readActiveComposerDraft(targetSession)
      if (mode === 'polish' && !rawDraft) {
        setStatus({ kind: 'error', text: '请先在聊天输入框中输入需要优化的内容' })
        return
      }

      const actionLabel =
        mode === 'polish' ? '优化提示词' : mode === 'suggest' ? '生成下一步建议' : '生成会话标题'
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
          contextMode: settings.contextMode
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
        const switchedAway = activeSessionIdRef.current !== targetSession.id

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

        const filled = fillActiveComposerDraft(targetSession, result.text)
        if (!filled) {
          setStatus({
            kind: 'error',
            text: '未能写入聊天输入框，请确认会话已打开',
            retryMode: mode
          })
          return
        }
        if (!switchedAway && targetSession.tabId) {
          requestNativeChatComposerFocus(targetSession.tabId, { revealDraft: true })
        }
        const targetNote = switchedAway
          ? `原会话「${targetSession.title}」的输入框`
          : '当前聊天输入框'
        setStatus({
          kind: 'success',
          text: `已写入${targetNote}（${modelLabel}${turnNote}）`,
          undoLabel: rawDraft ? '恢复原稿' : '清空写入',
          onUndo: () => {
            fillActiveComposerDraft(targetSession, rawDraft)
            setStatus({ kind: 'info', text: rawDraft ? '已恢复原草稿' : '已清空写入内容' })
          }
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

  return {
    runningMode,
    status,
    clearStatus,
    runAction
  }
}

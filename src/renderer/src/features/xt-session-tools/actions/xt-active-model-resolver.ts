import {
  readNativeChatComposerDraft,
  updateNativeChatComposerDraft
} from '@/components/native-chat/drafts/native-chat-composer-draft-store'
import { structuredAgentSessionDraftScopeKey } from '@/components/native-chat/drafts/native-chat-draft-scope'
import { callStructuredAgentSession } from '@/runtime/native-chat/requests/structured-agent-session-call'
import { ipcOrRuntimeTargetForHostId } from '@/runtime/rpc/targets/runtime-client-target'
import { chatPaneKey } from '../../../../../shared/agent-session/view/chat-pane-address'
import type { AgentSessionOptionsResult } from '../../../../../shared/agent-session/options/protocol/agent-session-options-result'
import type {
  XtContextMode,
  XtPromptGenerationMode,
  XtPromptGenerationResult,
  XtPromptPolishStyle
} from '../../../../../shared/xt-session-tools/xt-prompt-generation-types'
import type { XtSessionItem } from '../model/xt-session-target'
import { readActiveSessionContext } from './xt-session-context-reader'

export type XtResolvedChatModel = {
  agentId: string | null
  model: string | null
  effort: string | null
  source: 'live-options' | 'status' | 'none'
}

export async function resolveActiveChatModel(
  session: XtSessionItem | null
): Promise<XtResolvedChatModel> {
  if (!session) {
    return { agentId: null, model: null, effort: null, source: 'none' }
  }

  const target = ipcOrRuntimeTargetForHostId(session.hostId) ?? { kind: 'local' as const }
  try {
    const options = await callStructuredAgentSession<AgentSessionOptionsResult>(
      target,
      'agentSession.options',
      { sessionId: session.id }
    )
    const liveModel =
      options?.current?.model?.trim() || options?.current?.reportedModel?.trim() || null
    const liveEffort =
      options?.current?.effort?.trim() || options?.current?.reportedEffort?.trim() || null
    if (liveModel || session.agentType) {
      return {
        agentId: session.agentType,
        model: liveModel ?? session.model,
        effort: liveEffort,
        source: liveModel ? 'live-options' : session.model ? 'status' : 'none'
      }
    }
  } catch {
    // Fall back to agentStatusByPaneKey snapshot when host options RPC is unavailable.
  }

  return {
    agentId: session.agentType,
    model: session.model,
    effort: null,
    source: session.model || session.agentType ? 'status' : 'none'
  }
}

export function readActiveComposerDraft(session: XtSessionItem | null): string {
  if (!session) {
    return ''
  }
  const bySessionScope = readNativeChatComposerDraft(
    structuredAgentSessionDraftScopeKey(session.id)
  ).text.trim()
  if (bySessionScope) {
    return bySessionScope
  }
  const byChatKey = readNativeChatComposerDraft(chatPaneKey(session.id)).text.trim()
  if (byChatKey) {
    return byChatKey
  }
  if (session.tabId) {
    return readNativeChatComposerDraft(session.tabId).text.trim()
  }
  return ''
}

export function fillActiveComposerDraft(session: XtSessionItem | null, text: string): boolean {
  if (!session) {
    return false
  }
  updateNativeChatComposerDraft(
    structuredAgentSessionDraftScopeKey(session.id),
    { text },
    'immediate'
  )
  return true
}

export async function invokeActiveChatModel(args: {
  mode: XtPromptGenerationMode
  session: XtSessionItem | null
  resolvedModel?: XtResolvedChatModel | null
  draft?: string
  polishStyle?: XtPromptPolishStyle
  contextMode?: XtContextMode
}): Promise<XtPromptGenerationResult & { contextTurnCount?: number }> {
  const api = window.api?.xtSessionTools
  if (!api?.generatePrompt) {
    return { ok: false, error: '当前环境未挂载主进程模型调用桥接（需要重启桌面端生效）' }
  }
  const [resolved, sessionContext] = await Promise.all([
    args.resolvedModel ? Promise.resolve(args.resolvedModel) : resolveActiveChatModel(args.session),
    readActiveSessionContext(args.session, args.contextMode ?? 'recent_3')
  ])
  const result = await api.generatePrompt({
    mode: args.mode,
    agentId: resolved.agentId,
    model: resolved.model,
    effort: resolved.effort,
    draft: args.draft,
    polishStyle: args.polishStyle,
    sessionTitle: args.session?.title,
    workspaceLabel: args.session?.workspaceLabel,
    recentPrompt: args.session?.prompt,
    conversationContext: sessionContext.text || undefined,
    contextTurnCount: sessionContext.turnCount
  })
  if (!result || typeof result !== 'object' || typeof result.ok !== 'boolean') {
    return {
      ok: false,
      error: '后端暂未加载最新模型调用接口，请重启新版 myOrca 后重试'
    }
  }
  return { ...result, contextTurnCount: sessionContext.turnCount }
}

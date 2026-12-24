import { callStructuredAgentSession } from '@/runtime/native-chat/requests/structured-agent-session-call'
import { ipcOrRuntimeTargetForHostId } from '@/runtime/rpc/targets/runtime-client-target'
import type { AgentSessionHistoryResult } from '../../../../../shared/agent-session/agent-session-wire'
import type { AgentType } from '../../../../../shared/agent-status/contracts/agent-status-types'
import type {
  NativeChatBlock,
  NativeChatRole
} from '../../../../../shared/native-chat/native-chat-types'
import type { XtContextMode, XtSessionItem } from '../model/xt-session-target'

export type XtConversationMessageLike = {
  role: NativeChatRole
  blocks: readonly NativeChatBlock[]
}

export type XtSessionContextResult = {
  text: string
  turnCount: number
}

const MAX_MESSAGE_CHARS = 700
const MAX_TOTAL_CHARS = 4200

export function turnsForContextMode(mode: XtContextMode): number {
  if (mode === 'recent_1') {
    return 1
  }
  if (mode === 'recent_3') {
    return 3
  }
  if (mode === 'recent_5') {
    return 5
  }
  return 0
}

export function contextModeLabel(mode: XtContextMode): string {
  if (mode === 'recent_1') {
    return '参考最近 1 轮'
  }
  if (mode === 'recent_3') {
    return '参考最近 3 轮'
  }
  if (mode === 'recent_5') {
    return '参考最近 5 轮'
  }
  return '不带历史对话'
}

function extractTextFromBlocks(blocks: readonly NativeChatBlock[]): string {
  const parts: string[] = []
  for (const block of blocks) {
    if (block.type === 'text') {
      const trimmed = block.text.trim()
      if (trimmed) {
        parts.push(trimmed)
      }
    }
  }
  return parts.join('\n').trim()
}

function truncateText(text: string, maxChars: number): string {
  if (text.length <= maxChars) {
    return text
  }
  return `${text.slice(0, maxChars - 1)}…`
}

export function extractRecentConversationTurns(
  messages: readonly XtConversationMessageLike[],
  maxTurns: number,
  maxTotalChars = MAX_TOTAL_CHARS
): XtSessionContextResult {
  if (maxTurns <= 0 || messages.length === 0) {
    return { text: '', turnCount: 0 }
  }

  type Turn = { user: string[]; assistant: string[] }
  const turns: Turn[] = []
  let current: Turn | null = null

  for (const message of messages) {
    if (message.role !== 'user' && message.role !== 'assistant') {
      continue
    }
    const text = extractTextFromBlocks(message.blocks)
    if (!text) {
      continue
    }
    if (message.role === 'user') {
      current = { user: [text], assistant: [] }
      turns.push(current)
    } else if (current) {
      current.assistant.push(text)
    } else {
      current = { user: [], assistant: [text] }
      turns.push(current)
    }
  }

  const recent = turns.slice(-maxTurns)
  if (recent.length === 0) {
    return { text: '', turnCount: 0 }
  }

  const sections: string[] = []
  let usedChars = 0
  let includedTurns = 0

  for (let i = recent.length - 1; i >= 0; i -= 1) {
    const turn = recent[i]
    const lines: string[] = []
    if (turn.user.length > 0) {
      lines.push(`用户：${truncateText(turn.user.join('\n'), MAX_MESSAGE_CHARS)}`)
    }
    if (turn.assistant.length > 0) {
      lines.push(`助手：${truncateText(turn.assistant.join('\n'), MAX_MESSAGE_CHARS)}`)
    }
    const block = lines.join('\n')
    if (sections.length > 0 && usedChars + block.length > maxTotalChars) {
      break
    }
    sections.unshift(truncateText(block, maxTotalChars))
    usedChars += block.length + 2
    includedTurns += 1
  }

  return {
    text: sections.join('\n\n'),
    turnCount: includedTurns
  }
}

export async function readActiveSessionContext(
  session: XtSessionItem | null,
  contextMode: XtContextMode
): Promise<XtSessionContextResult> {
  const maxTurns = turnsForContextMode(contextMode)
  if (!session || maxTurns <= 0) {
    return { text: '', turnCount: 0 }
  }

  const target = ipcOrRuntimeTargetForHostId(session.hostId) ?? { kind: 'local' as const }
  try {
    const history = await callStructuredAgentSession<AgentSessionHistoryResult>(
      target,
      'agentSession.history',
      {
        sessionId: session.id,
        direction: 'before',
        limit: Math.min(80, maxTurns * 12)
      }
    )
    const items = history?.page?.items ?? []
    const messages: XtConversationMessageLike[] = []
    for (const item of items) {
      if (item.agentId || item.body.kind !== 'message') {
        continue
      }
      messages.push({ role: item.body.role, blocks: item.body.blocks })
    }
    const extracted = extractRecentConversationTurns(messages, maxTurns)
    if (extracted.text) {
      return extracted
    }
  } catch {
    // Fall back to provider transcript reader when structured history RPC is unavailable.
  }

  if (session.agentType && window.api?.nativeChat?.readSession) {
    try {
      const snapshot = await window.api.nativeChat.readSession(
        session.agentType as AgentType,
        session.id,
        maxTurns * 6
      )
      const messages = snapshot && 'messages' in snapshot ? snapshot.messages : []
      const extracted = extractRecentConversationTurns(messages, maxTurns)
      if (extracted.text) {
        return extracted
      }
    } catch {
      // Ignore transcript fallback errors and let caller proceed with basic metadata.
    }
  }

  return { text: '', turnCount: 0 }
}

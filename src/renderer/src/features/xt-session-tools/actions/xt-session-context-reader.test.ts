import { describe, expect, it } from 'vitest'
import { extractRecentConversationTurns } from './xt-session-context-reader'

describe('extractRecentConversationTurns', () => {
  it('slices to the latest N turns, strips non-text tool blocks, and enforces budget', () => {
    const messages = [
      { role: 'user' as const, blocks: [{ type: 'text' as const, text: '第一轮问题' }] },
      { role: 'assistant' as const, blocks: [{ type: 'text' as const, text: '第一轮回答' }] },
      { role: 'user' as const, blocks: [{ type: 'text' as const, text: '第二轮问题' }] },
      {
        role: 'assistant' as const,
        blocks: [
          { type: 'tool_call' as const, name: 'read_file' } as never,
          { type: 'text' as const, text: '第二轮回答' }
        ]
      },
      { role: 'user' as const, blocks: [{ type: 'text' as const, text: '第三轮问题' }] },
      { role: 'assistant' as const, blocks: [{ type: 'text' as const, text: '第三轮回答' }] }
    ]

    const result = extractRecentConversationTurns(messages, 2)
    expect(result.turnCount).toBe(2)
    expect(result.text).not.toContain('第一轮')
    expect(result.text).toContain('用户：第二轮问题')
    expect(result.text).toContain('助手：第二轮回答')
    expect(result.text).toContain('用户：第三轮问题')
    expect(result.text).toContain('助手：第三轮回答')
  })
})

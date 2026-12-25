import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import type { TuiAgent } from '../../shared/agent-launch/catalog/tui-agent'
import { getCommitMessageAgentSpec } from '../../shared/source-control/ai/generation/commit-message-agent-spec'
import type {
  ResolvedSourceControlAiGenerationParams,
  SourceControlAiSettingsInput
} from '../../shared/source-control/ai/source-control-ai-operation-resolution'
import type {
  XtPromptGenerationRequest,
  XtPromptGenerationResult
} from '../../shared/xt-session-tools/xt-prompt-generation-types'
import { runGenerationRequest } from '../text-generation/agent-generation-request'
import { resolveCommitMessageSettings } from '../text-generation/commit-message-text-generation'
import { spawnSourceControlAgent } from '../text-generation/execution/source-control-agent-launch'

export type XtPromptSettingsSource = {
  getSettings: () => SourceControlAiSettingsInput
}

function resolveLowestThinkingEffort(agentId: TuiAgent, modelId: string): string | undefined {
  const spec = getCommitMessageAgentSpec(agentId)
  const model = spec?.models.find((entry) => entry.id === modelId)
  if (model?.thinkingLevels && model.thinkingLevels.length > 0) {
    const minimal = model.thinkingLevels.find(
      (level) => level.id === 'minimal' || level.id === 'none'
    )
    if (minimal) {
      return minimal.id
    }
    const low = model.thinkingLevels.find((level) => level.id === 'low')
    if (low) {
      return low.id
    }
    return model.thinkingLevels[0]?.id
  }
  if (agentId === 'claude' || agentId === 'codex') {
    return 'low'
  }
  return undefined
}

function resolveGenerationParams(
  request: XtPromptGenerationRequest,
  store: XtPromptSettingsSource
):
  | { ok: true; params: ResolvedSourceControlAiGenerationParams; fallbackUsed: boolean }
  | { ok: false; error: string } {
  const settings = store.getSettings()
  const requestedAgent = request.agentId?.trim() || ''
  const requestedModel = request.model?.trim() || ''

  if (requestedAgent) {
    const spec = getCommitMessageAgentSpec(requestedAgent as TuiAgent)
    if (spec) {
      const override = settings.agentCmdOverrides?.[requestedAgent]?.trim()
      const modelId = requestedModel || spec.defaultModelId
      const lowestEffort = resolveLowestThinkingEffort(spec.id, modelId)
      return {
        ok: true,
        fallbackUsed: false,
        params: {
          agentId: spec.id,
          model: modelId,
          ...(lowestEffort ? { thinkingLevel: lowestEffort } : {}),
          ...(override ? { agentCommandOverride: override } : {})
        }
      }
    }
  }

  const fallback = resolveCommitMessageSettings(settings, undefined, 'commitMessage')
  if (fallback.ok) {
    const lowestEffort =
      fallback.params.agentId !== 'custom'
        ? resolveLowestThinkingEffort(fallback.params.agentId, fallback.params.model)
        : undefined
    return {
      ok: true,
      fallbackUsed: true,
      params: {
        ...fallback.params,
        ...(lowestEffort ? { thinkingLevel: lowestEffort } : {})
      }
    }
  }

  return {
    ok: false,
    error:
      fallback.error ||
      '未能解析当前会话对应的可用模型，请在聊天窗口确认已选择模型或在 Orca 设置中配置默认 AI 文本生成模型'
  }
}

function buildPromptForRequest(request: XtPromptGenerationRequest): string {
  const conversationContext = (request.conversationContext ?? '').trim().slice(0, 5000)
  const contextLines = [
    request.workspaceLabel ? `工作区：${request.workspaceLabel}` : '',
    request.sessionTitle ? `当前会话标题：${request.sessionTitle}` : '',
    !conversationContext && request.recentPrompt
      ? `最近一条用户指令：${request.recentPrompt.slice(0, 600)}`
      : ''
  ].filter(Boolean)
  const metaBlock = contextLines.length > 0 ? `${contextLines.join('\n')}\n` : ''
  const transcriptBlock = conversationContext
    ? `最近多轮对话上下文：\n${conversationContext}\n`
    : ''
  const contextBlock = `${metaBlock}${transcriptBlock}${metaBlock || transcriptBlock ? '\n' : ''}`

  if (request.mode === 'polish') {
    const draft = (request.draft ?? '').trim()
    const styleInstruction =
      request.polishStyle === 'structured'
        ? '请按「目标 / 约束 / 验收标准」的分步结构重写，条理清晰、可执行。'
        : '请保持简短直接、精炼措辞，突出核心目标与关键约束。'
    return [
      '你是一个资深的软件工程提示词优化助手。',
      `${contextBlock}${styleInstruction}`,
      '要求：直接输出优化后的最终提示词正文，不要输出寒暄、解释、标题前缀或 Markdown 代码块包裹。',
      '',
      '原始草稿：',
      draft
    ].join('\n')
  }

  if (request.mode === 'suggest') {
    return [
      '你是一个资深软件工程协作助手。请结合当前会话上下文，生成一条用户现在最适合直接发送给 AI 编程助手的「下一步指令」。',
      `${contextBlock}要求：直接输出可直接粘贴发送的中文指令正文，聚焦最关键的推进动作与验证方式，不要输出寒暄、编号列表说明或代码块包裹。`
    ].join('\n')
  }

  return [
    '请为当前研发会话生成一个简短清晰的中文标题（不超过 18 个字），准确概括核心主题。',
    `${contextBlock}要求：只输出标题本身，不要带引号、句号或任何解释。`
  ].join('\n')
}

function cleanGeneratedText(raw: string, mode: XtPromptGenerationRequest['mode']): string {
  let text = raw.trim()
  if (text.startsWith('```') && text.endsWith('```')) {
    const lines = text.split(/\r?\n/)
    if (lines.length >= 3) {
      text = lines.slice(1, -1).join('\n').trim()
    }
  }
  if (mode === 'rename') {
    text =
      text
        .split(/\r?\n/)[0]
        ?.replace(/^[\u300c\u201c"'`]+|[\u300d\u201d"'`\u3002\uff01!]+$/g, '')
        .trim() ?? ''
  }
  return text
}

export async function executeXtPromptGeneration(
  request: XtPromptGenerationRequest | null | undefined,
  store: XtPromptSettingsSource
): Promise<XtPromptGenerationResult> {
  if (!request || typeof request !== 'object' || !request.mode) {
    return { ok: false, error: '无效的模型生成请求' }
  }
  if (request.mode === 'polish' && !(request.draft ?? '').trim()) {
    return { ok: false, error: '请先在聊天输入框中输入需要优化的内容' }
  }

  const resolved = resolveGenerationParams(request, store)
  if (!resolved.ok) {
    return { ok: false, error: resolved.error }
  }

  const prompt = buildPromptForRequest(request)
  const laneId = `xt-session-tools:${request.mode}:${randomUUID()}`
  const result = await runGenerationRequest({
    params: resolved.params,
    prompt,
    target: {
      kind: 'local',
      cwd: tmpdir(),
      laneId
    },
    operation: 'prompt-suggestion',
    spawnAgent: spawnSourceControlAgent
  })

  if (!result.success) {
    return {
      ok: false,
      error: result.error || '模型调用失败',
      agentId: resolved.params.agentId,
      model: resolved.params.model
    }
  }

  const text = cleanGeneratedText(result.rawOutput, request.mode)
  if (!text) {
    return {
      ok: false,
      error: '模型返回内容为空，请重试',
      agentId: resolved.params.agentId,
      model: resolved.params.model
    }
  }

  return {
    ok: true,
    text,
    agentId: resolved.params.agentId,
    model: resolved.params.model,
    ...(resolved.params.thinkingLevel ? { thinkingLevel: resolved.params.thinkingLevel } : {}),
    fallbackUsed: resolved.fallbackUsed
  }
}

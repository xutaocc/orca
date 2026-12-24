import { useAppStore } from '@/store/index'
import type { XtPolishStyle, XtSessionItem } from '../model/xt-session-target'

export function renameXtSession(
  tabId: string | null | undefined,
  nextTitle: string
): { ok: true; title: string } | { ok: false; error: string } {
  const trimmed = nextTitle.trim()
  if (!tabId) {
    return { ok: false, error: '当前会话未在标签页中打开，无法直接重命名' }
  }
  if (!trimmed) {
    return { ok: false, error: '会话名称不能为空' }
  }
  useAppStore.getState().setTabCustomTitle(tabId, trimmed)
  return { ok: true, title: trimmed }
}

export function buildSuggestedSessionTitle(session: XtSessionItem | null): string {
  if (!session) {
    return ''
  }
  const source = session.prompt.trim() || session.title.trim()
  const firstLine = source.split(/\r?\n/)[0]?.replace(/\s+/g, ' ').trim() ?? ''
  if (!firstLine) {
    return session.title
  }
  return firstLine.length > 26 ? `${firstLine.slice(0, 26)}…` : firstLine
}

export function buildPolishedPrompt(
  draft: string,
  session: XtSessionItem | null,
  style: XtPolishStyle
): string {
  const cleanDraft = draft.trim()
  if (!cleanDraft) {
    return ''
  }
  const contextLine = session ? `当前会话上下文：${session.workspaceLabel} / ${session.title}` : ''
  if (style === 'concise') {
    return [
      contextLine,
      `目标：${cleanDraft}`,
      '要求：直接给出可执行改动与关键验证结果，保持改动范围聚焦。'
    ]
      .filter(Boolean)
      .join('\n')
  }
  return [
    contextLine,
    '【目标】',
    cleanDraft,
    '',
    '【约束】',
    '- 保持现有架构与代码风格一致，避免引入无关改动',
    '- 如涉及跨平台或边界条件，请一并处理',
    '',
    '【验收标准】',
    '- 核心功能在真实场景下验证通过',
    '- 相关类型检查与静态检查无新增错误'
  ]
    .filter((line, index) => index > 0 || Boolean(line))
    .join('\n')
}

export function buildNextStepPrompt(session: XtSessionItem | null): string {
  if (!session) {
    return '请结合当前工作区进展，给出最关键的下一步行动建议和验收项。'
  }
  const promptHint = session.prompt ? `\n最近一次指令摘要：${session.prompt.slice(0, 140)}` : ''
  return `基于当前会话「${session.title}」（${session.workspaceLabel}）的现状，列出接下来最值得优先推进的 2~3 个具体步骤，并说明每步的预期产出与验证方式。${promptHint}`
}

export function formatRelativeTime(timestamp: number | null, now: number): string {
  if (!timestamp || !Number.isFinite(timestamp)) {
    return ''
  }
  const diffSec = Math.max(0, Math.floor((now - timestamp) / 1000))
  if (diffSec < 45) {
    return '刚刚'
  }
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) {
    return `${diffMin} 分钟前`
  }
  const diffHour = Math.floor(diffMin / 60)
  if (diffHour < 24) {
    return `${diffHour} 小时前`
  }
  const diffDay = Math.floor(diffHour / 24)
  return `${diffDay} 天前`
}

export function formatDurationCompact(durationMs: number | null): string {
  if (durationMs === null || !Number.isFinite(durationMs) || durationMs < 1000) {
    return ''
  }
  const totalSec = Math.floor(durationMs / 1000)
  const min = Math.floor(totalSec / 60)
  const sec = totalSec % 60
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
}

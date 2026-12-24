export type XtPromptGenerationMode = 'polish' | 'suggest' | 'rename'

export type XtPromptPolishStyle = 'concise' | 'structured'

export type XtContextMode = 'off' | 'recent_1' | 'recent_3' | 'recent_5'

export type XtPromptGenerationRequest = {
  mode: XtPromptGenerationMode
  agentId: string | null
  model: string | null
  effort?: string | null
  draft?: string
  polishStyle?: XtPromptPolishStyle
  sessionTitle?: string
  workspaceLabel?: string
  recentPrompt?: string
  conversationContext?: string
  contextTurnCount?: number
}

export type XtPromptGenerationResult =
  | {
      ok: true
      text: string
      agentId: string
      model: string
      fallbackUsed: boolean
    }
  | {
      ok: false
      error: string
      agentId?: string
      model?: string
    }

export const XT_SESSION_TOOLS_GENERATE_PROMPT_CHANNEL = 'xtSessionTools:generatePrompt' as const

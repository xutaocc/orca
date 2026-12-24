import { ipcRenderer } from 'electron'
import {
  XT_SESSION_TOOLS_GENERATE_PROMPT_CHANNEL,
  type XtPromptGenerationRequest,
  type XtPromptGenerationResult
} from '../../shared/xt-session-tools/xt-prompt-generation-types'

export type XtSessionToolsApi = {
  generatePrompt: (request: XtPromptGenerationRequest) => Promise<XtPromptGenerationResult>
}

export const xtSessionToolsApi: XtSessionToolsApi = {
  generatePrompt: (request) => ipcRenderer.invoke(XT_SESSION_TOOLS_GENERATE_PROMPT_CHANNEL, request)
}

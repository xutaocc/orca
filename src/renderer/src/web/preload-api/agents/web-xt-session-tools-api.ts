import type { XtSessionToolsApi } from '../../../../../preload/api/xt-session-tools-bridge'
import {
  XT_SESSION_TOOLS_GENERATE_PROMPT_RPC,
  type XtPromptGenerationResult
} from '../../../../../shared/xt-session-tools/xt-prompt-generation-types'
import { callRuntimeResult } from '../../runtime/client/web-runtime-calls'

export function createWebXtSessionToolsApi(): XtSessionToolsApi {
  return {
    generatePrompt: (request) =>
      callRuntimeResult<XtPromptGenerationResult>(XT_SESSION_TOOLS_GENERATE_PROMPT_RPC, request)
  }
}

import { XtPromptGenerationParamsSchema } from '../../shared/rpc-contract/xt-session-tools-params'
import { XT_SESSION_TOOLS_GENERATE_PROMPT_RPC } from '../../shared/xt-session-tools/xt-prompt-generation-types'
import { defineMethod } from '../runtime/rpc/core'
import { executeXtPromptGeneration } from './xt-prompt-generation-core'

export const XT_SESSION_TOOLS_METHODS = [
  defineMethod({
    name: XT_SESSION_TOOLS_GENERATE_PROMPT_RPC,
    permission: 'workspace',
    share: 'not-shared',
    params: XtPromptGenerationParamsSchema,
    handler: async (params, { runtime }) =>
      executeXtPromptGeneration(params, {
        getSettings: () => runtime.requireStore().getSettings()
      })
  })
]

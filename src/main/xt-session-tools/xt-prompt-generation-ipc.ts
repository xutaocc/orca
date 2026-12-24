import { ipcMain } from 'electron'
import {
  XT_SESSION_TOOLS_GENERATE_PROMPT_CHANNEL,
  type XtPromptGenerationRequest,
  type XtPromptGenerationResult
} from '../../shared/xt-session-tools/xt-prompt-generation-types'
import type { NativeAppSettingsSource } from '../ipc/native-app-handlers'
import { isFullTrustUIRenderer } from '../ipc/ui'
import { executeXtPromptGeneration } from './xt-prompt-generation-core'

export function registerXtSessionToolsHandlers(store: NativeAppSettingsSource): () => void {
  ipcMain.handle(
    XT_SESSION_TOOLS_GENERATE_PROMPT_CHANNEL,
    async (event, rawRequest: unknown): Promise<XtPromptGenerationResult> => {
      if (!isFullTrustUIRenderer(event.sender)) {
        return { ok: false, error: '未授权的渲染进程调用' }
      }
      return executeXtPromptGeneration(rawRequest as XtPromptGenerationRequest | null, store)
    }
  )

  return () => {
    ipcMain.removeHandler?.(XT_SESSION_TOOLS_GENERATE_PROMPT_CHANNEL)
  }
}

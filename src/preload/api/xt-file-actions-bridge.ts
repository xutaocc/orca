import { ipcRenderer } from 'electron'

export type XtOpenInDefaultBrowserRequest =
  | { kind: 'local-path'; filePath: string; fileName?: string; mimeType: string }
  | { kind: 'bytes'; contentBase64: string; fileName: string; mimeType: string }

export type XtFileActionsApi = {
  openFileInDefaultBrowser: (args: XtOpenInDefaultBrowserRequest) => Promise<{ ok: boolean }>
}

export const xtFileActionsApi: XtFileActionsApi = {
  openFileInDefaultBrowser: (args) => ipcRenderer.invoke('xtFileActions:openInDefaultBrowser', args)
}

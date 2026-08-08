/**
 * The only bridge between the renderer and Node.
 *
 * `contextIsolation` stays on and `nodeIntegration` stays off, so the renderer never
 * holds a reference to `fs` or `ipcRenderer` directly. Everything it can do to the
 * user's card is enumerated here.
 */

import { contextBridge, ipcRenderer } from 'electron'
import { IPC, type CardApi } from '../shared/ipc'
import type { TransferProgress } from '../shared/types'

const api: CardApi = {
  detectCards: () => ipcRenderer.invoke(IPC.detectCards),
  pickFolder: () => ipcRenderer.invoke(IPC.pickFolder),
  openCard: (rootPath) => ipcRenderer.invoke(IPC.openCard, rootPath),
  getRecents: () => ipcRenderer.invoke(IPC.getRecents),

  openSystem: (system) => ipcRenderer.invoke(IPC.openSystem, system),
  getEntry: (system, entryId) => ipcRenderer.invoke(IPC.getEntry, system, entryId),
  saveEntry: (system, entryId, edits) => ipcRenderer.invoke(IPC.saveEntry, system, entryId, edits),

  pickImage: () => ipcRenderer.invoke(IPC.pickImage),
  setArt: (system, entryId, sourcePath) => ipcRenderer.invoke(IPC.setArt, system, entryId, sourcePath),

  pickRoms: (system) => ipcRenderer.invoke(IPC.pickRoms, system),
  addRoms: (system, sources, group) => ipcRenderer.invoke(IPC.addRoms, system, sources, group),

  getDeletePlan: (system, entryId) => ipcRenderer.invoke(IPC.getDeletePlan, system, entryId),
  deleteEntry: (system, entryId) => ipcRenderer.invoke(IPC.deleteEntry, system, entryId),

  getHealth: (system) => ipcRenderer.invoke(IPC.getHealth, system),

  onTransferProgress: (handler: (progress: TransferProgress) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, progress: TransferProgress): void => handler(progress)
    ipcRenderer.on(IPC.transferProgress, listener)
    return () => {
      ipcRenderer.removeListener(IPC.transferProgress, listener)
    }
  }
}

contextBridge.exposeInMainWorld('api', api)

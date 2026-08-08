/**
 * IPC handlers.
 *
 * Thin by design: each handler validates its arguments, delegates to `session`, and
 * converts thrown errors into a shape the renderer can display. No filesystem or XML
 * logic lives here.
 */

import { BrowserWindow, dialog, ipcMain } from 'electron'
import { IPC } from '@shared/ipc'
import type { TransferProgress } from '@shared/types'
import { getSystem } from './card/catalog'
import * as session from './session'
import { loadSettings } from './settings'

/** Reject anything that is not a plain non-empty string. */
function requireString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`${label} must be a non-empty string`)
  }
  return value
}

function requireStringArray(value: unknown, label: string): string[] {
  if (!Array.isArray(value) || value.some((v) => typeof v !== 'string')) {
    throw new Error(`${label} must be an array of strings`)
  }
  return value as string[]
}

/** Edits arrive from the renderer, so validate the shape before touching a file. */
function requireEdits(value: unknown): Record<string, string> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('edits must be an object')
  }
  const out: Record<string, string> = {}
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!/^[A-Za-z_][\w:.\-]*$/.test(key)) throw new Error(`invalid tag name: ${key}`)
    if (typeof raw !== 'string') throw new Error(`value for ${key} must be a string`)
    out[key] = raw
  }
  return out
}

function broadcastProgress(progress: TransferProgress): void {
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send(IPC.transferProgress, progress)
  }
}

export function registerIpcHandlers(): void {
  ipcMain.handle(IPC.detectCards, () => session.findCards())

  ipcMain.handle(IPC.getRecents, () => loadSettings().recentCards)

  ipcMain.handle(IPC.pickFolder, async () => {
    const result = await dialog.showOpenDialog({
      title: 'Select the ROMS folder on your SD card',
      properties: ['openDirectory']
    })
    return result.canceled ? null : (result.filePaths[0] ?? null)
  })

  ipcMain.handle(IPC.openCard, (_event, rootPath: unknown) =>
    session.openCard(requireString(rootPath, 'rootPath'))
  )

  ipcMain.handle(IPC.openSystem, (_event, system: unknown) =>
    session.openSystem(requireString(system, 'system'))
  )

  ipcMain.handle(IPC.getEntry, (_event, system: unknown, entryId: unknown) =>
    session.getEntry(requireString(system, 'system'), requireString(entryId, 'entryId'))
  )

  ipcMain.handle(IPC.saveEntry, (_event, system: unknown, entryId: unknown, edits: unknown) =>
    session.saveEntry(requireString(system, 'system'), requireString(entryId, 'entryId'), requireEdits(edits))
  )

  ipcMain.handle(IPC.pickImage, async () => {
    const result = await dialog.showOpenDialog({
      title: 'Choose box art',
      properties: ['openFile'],
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp'] }]
    })
    return result.canceled ? null : (result.filePaths[0] ?? null)
  })

  ipcMain.handle(IPC.setArt, (_event, system: unknown, entryId: unknown, sourcePath: unknown) =>
    session.setArt(
      requireString(system, 'system'),
      requireString(entryId, 'entryId'),
      requireString(sourcePath, 'sourcePath')
    )
  )

  ipcMain.handle(IPC.pickRoms, async (_event, system: unknown) => {
    const key = requireString(system, 'system')
    const definition = getSystem(key)

    const filters = definition
      ? [
          { name: `${definition.displayName} ROMs`, extensions: definition.extensions },
          { name: 'All files', extensions: ['*'] }
        ]
      : [{ name: 'All files', extensions: ['*'] }]

    const result = await dialog.showOpenDialog({
      title: `Add ROMs to ${definition?.displayName ?? key}`,
      properties: ['openFile', 'multiSelections'],
      filters
    })
    return result.canceled ? [] : result.filePaths
  })

  ipcMain.handle(IPC.addRoms, (_event, system: unknown, sources: unknown, group: unknown) =>
    session.addRoms(
      requireString(system, 'system'),
      requireStringArray(sources, 'sources'),
      typeof group === 'string' ? group : '',
      broadcastProgress
    )
  )

  ipcMain.handle(IPC.getDeletePlan, (_event, system: unknown, entryId: unknown) =>
    session.getDeletePlan(requireString(system, 'system'), requireString(entryId, 'entryId'))
  )

  ipcMain.handle(IPC.deleteEntry, (_event, system: unknown, entryId: unknown) =>
    session.deleteEntry(requireString(system, 'system'), requireString(entryId, 'entryId'))
  )

  ipcMain.handle(IPC.getHealth, (_event, system: unknown) =>
    session.getHealth(requireString(system, 'system'))
  )
}

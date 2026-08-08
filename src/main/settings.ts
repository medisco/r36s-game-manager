/**
 * Persisted app settings.
 *
 * A JSON file in the Electron user-data directory. Deliberately hand-rolled rather
 * than pulling in electron-store: the entire requirement is a list of recent card
 * paths, and the current electron-store is ESM-only, which is a real complication in
 * a CommonJS main process for no benefit at this size.
 */

import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { app } from 'electron'

export interface Settings {
  /** Recently opened card roots, most recent first. */
  recentCards: string[]
  /** Card to reopen on launch, if it is still present. */
  lastCard: string | null
}

const DEFAULTS: Settings = { recentCards: [], lastCard: null }

const MAX_RECENTS = 8

let cache: Settings | null = null

function settingsPath(): string {
  return join(app.getPath('userData'), 'settings.json')
}

export function loadSettings(): Settings {
  if (cache) return cache

  try {
    const raw = readFileSync(settingsPath(), 'utf8')
    const parsed = JSON.parse(raw) as Partial<Settings>
    cache = {
      recentCards: Array.isArray(parsed.recentCards) ? parsed.recentCards.filter((p) => typeof p === 'string') : [],
      lastCard: typeof parsed.lastCard === 'string' ? parsed.lastCard : null
    }
  } catch {
    // Missing or corrupt settings are not worth surfacing; start fresh.
    cache = { ...DEFAULTS }
  }
  return cache
}

export function saveSettings(next: Settings): void {
  cache = next
  try {
    writeFileSync(settingsPath(), JSON.stringify(next, null, 2), 'utf8')
  } catch {
    // Settings are a convenience; failing to persist them must not break the app.
  }
}

/** Record a card as opened, promoting it to the head of the recents list. */
export function rememberCard(rootPath: string): Settings {
  const current = loadSettings()
  const recents = [rootPath, ...current.recentCards.filter((p) => p !== rootPath)].slice(0, MAX_RECENTS)
  const next: Settings = { recentCards: recents, lastCard: rootPath }
  saveSettings(next)
  return next
}

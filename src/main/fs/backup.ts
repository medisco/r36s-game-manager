/**
 * Gamelist backups.
 *
 * The app writes directly to the card, so the safety net is a copy of the original
 * taken before the first write of each session. One backup per session rather than per
 * save: the point is to preserve the state the card arrived in, and re-copying on every
 * keystroke would bury that under near-identical files.
 *
 * Backups live on the card itself (`<system>/.gamemanager-backups/`) so they travel
 * with it — a card recovered on another machine still carries its own history.
 */

import { copyFile, mkdir, readdir, stat, unlink } from 'node:fs/promises'
import { join } from 'node:path'

export const BACKUP_DIR = '.gamemanager-backups'

/** How many backups to keep per system before pruning the oldest. */
export const MAX_BACKUPS = 10

/** Systems already backed up in this session, keyed by absolute gamelist path. */
const backedUpThisSession = new Set<string>()

/** Filesystem-safe ISO timestamp: 2026-08-08T14-32-05. */
function timestamp(date: Date): string {
  return date.toISOString().replace(/\.\d+Z$/, '').replace(/:/g, '-')
}

/**
 * Copy a gamelist into its backup directory, once per session.
 *
 * Returns the backup path, or null when this file was already backed up or does not
 * exist yet (a system gaining its first gamelist has nothing to preserve).
 */
export async function backupGamelist(gamelistPath: string, now = new Date()): Promise<string | null> {
  if (backedUpThisSession.has(gamelistPath)) return null

  try {
    await stat(gamelistPath)
  } catch {
    // Nothing to back up; mark it handled so a later save does not retry the stat.
    backedUpThisSession.add(gamelistPath)
    return null
  }

  const systemDir = join(gamelistPath, '..')
  const backupDir = join(systemDir, BACKUP_DIR)
  await mkdir(backupDir, { recursive: true })

  const target = join(backupDir, `gamelist-${timestamp(now)}.xml`)
  await copyFile(gamelistPath, target)
  backedUpThisSession.add(gamelistPath)

  await pruneBackups(backupDir)
  return target
}

/** Delete the oldest backups beyond `MAX_BACKUPS`. */
async function pruneBackups(backupDir: string): Promise<void> {
  let names: string[]
  try {
    names = await readdir(backupDir)
  } catch {
    return
  }

  // Timestamped names sort chronologically, so lexical order is chronological order.
  const backups = names.filter((n) => n.startsWith('gamelist-') && n.endsWith('.xml')).sort()

  const excess = backups.length - MAX_BACKUPS
  if (excess <= 0) return

  await Promise.all(
    backups.slice(0, excess).map((name) =>
      unlink(join(backupDir, name)).catch(() => {
        // A backup we cannot delete is not worth failing a save over.
      })
    )
  )
}

/** List a system's backups, newest first. */
export async function listBackups(systemDir: string): Promise<string[]> {
  const backupDir = join(systemDir, BACKUP_DIR)
  try {
    const names = await readdir(backupDir)
    return names
      .filter((n) => n.startsWith('gamelist-') && n.endsWith('.xml'))
      .sort()
      .reverse()
      .map((n) => join(backupDir, n))
  } catch {
    return []
  }
}

/** Forget session state. Exposed for tests and for when the user switches cards. */
export function resetBackupSession(): void {
  backedUpThisSession.clear()
}

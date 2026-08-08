/**
 * Finding the ROM card.
 *
 * The card is a removable drive whose root is full of system directories — `E:\` on
 * one machine, `/Volumes/ROMS` or `/media/user/ROMS` on another. Rather than hardcode
 * a path, score every mounted root by how many of its child directories match the
 * system catalog. A real card matches dozens; a random drive matches none.
 */

import { readdir, stat } from 'node:fs/promises'
import { platform } from 'node:os'
import { join } from 'node:path'
import type { CardInfo } from '@shared/types'
import { NON_SYSTEM_DIRS, isKnownSystem } from './catalog'

/** Below this many matching directories, a folder is not treated as a card. */
export const MIN_SYSTEM_MATCHES = 5

/** Candidate mount points to probe, by platform. */
async function candidateRoots(): Promise<string[]> {
  const os = platform()

  if (os === 'win32') {
    const roots: string[] = []
    for (let code = 'A'.charCodeAt(0); code <= 'Z'.charCodeAt(0); code++) {
      roots.push(`${String.fromCharCode(code)}:\\`)
    }
    return roots
  }

  if (os === 'darwin') {
    return listChildren('/Volumes')
  }

  // Linux: removable media is conventionally mounted under /media/<user> or /run/media/<user>.
  const roots: string[] = []
  for (const base of ['/media', '/run/media', '/mnt']) {
    const children = await listChildren(base)
    roots.push(...children)
    // /media/<user>/<label> is one level deeper than /media/<label>.
    for (const child of children) {
      roots.push(...(await listChildren(child)))
    }
  }
  return roots
}

async function listChildren(dir: string): Promise<string[]> {
  try {
    const names = await readdir(dir)
    return names.map((n) => join(dir, n))
  } catch {
    return []
  }
}

/**
 * Count child directories of `root` that name a known system.
 *
 * Returns -1 when the path is unreadable, which is the normal case for empty optical
 * drives and unmounted letters on Windows.
 */
export async function scoreRoot(root: string): Promise<number> {
  let entries
  try {
    entries = await readdir(root, { withFileTypes: true })
  } catch {
    return -1
  }

  let matches = 0
  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    const name = entry.name.toLowerCase()
    if (NON_SYSTEM_DIRS.has(name)) continue
    if (isKnownSystem(name)) matches++
  }
  return matches
}

/**
 * Probe every mount point and return the ones that look like ROM cards, best first.
 *
 * Probing is done concurrently; unreadable roots are simply skipped. On Windows this
 * touches all 26 drive letters, which is fast because failures return immediately.
 */
export async function detectCards(): Promise<CardInfo[]> {
  const roots = await candidateRoots()

  const scored = await Promise.all(
    roots.map(async (root) => ({ root, matches: await scoreRoot(root) }))
  )

  const cards: CardInfo[] = []
  for (const { root, matches } of scored) {
    if (matches < MIN_SYSTEM_MATCHES) continue
    cards.push({ rootPath: root, matchedSystems: matches })
  }

  cards.sort((a, b) => b.matchedSystems - a.matchedSystems)
  return cards
}

/**
 * Validate a folder the user picked by hand.
 *
 * Unlike detection this does not enforce `MIN_SYSTEM_MATCHES` — if someone points at a
 * single system folder's parent, respect it — but it does report the score so the UI
 * can warn when a pick looks wrong.
 */
export async function inspectFolder(rootPath: string): Promise<CardInfo | null> {
  try {
    const info = await stat(rootPath)
    if (!info.isDirectory()) return null
  } catch {
    return null
  }

  const matches = await scoreRoot(rootPath)
  return { rootPath, matchedSystems: Math.max(matches, 0) }
}

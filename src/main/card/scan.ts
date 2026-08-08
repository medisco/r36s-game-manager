/**
 * Reading a card: which systems exist, what is in each, and what is broken.
 *
 * Two speeds on purpose. `scanSystems` runs over the whole card and must stay fast,
 * so it counts entries with a cheap text scan and never touches individual ROM or art
 * files. `loadSystem` runs for one system the user actually opened and can afford to
 * stat everything.
 */

import { readFile, readdir, stat } from 'node:fs/promises'
import { join, posix } from 'node:path'
import type { GameIndexItem, HealthIssue, HealthReport, MediaConvention, SystemInfo } from '@shared/types'
import { NON_ROM_SUBDIRS, NON_SYSTEM_DIRS, displayNameFor, looksLikeRom } from './catalog'
import { decodeSource, parseGamelist, type GamelistDocument } from '../gamelist/parse'
import { inferMediaConvention, normalizeRelPath } from '../gamelist/media'

export const GAMELIST_NAME = 'gamelist.xml'

/** Convert a gamelist-style relative path to an absolute OS path. */
export function resolveOnCard(systemDir: string, relPath: string): string {
  const clean = normalizeRelPath(relPath)
  return join(systemDir, ...clean.split('/'))
}

async function fileExists(path: string): Promise<boolean> {
  try {
    await stat(path)
    return true
  } catch {
    return false
  }
}

async function fileSize(path: string): Promise<number> {
  try {
    return (await stat(path)).size
  } catch {
    return 0
  }
}

/**
 * Count `<game>` and `<folder>` elements without building a document.
 *
 * Used for the sidebar, where parsing all ~110 systems would cost far more than the
 * number is worth. The full parse happens when a system is opened.
 */
function countEntriesCheaply(text: string): number {
  const games = text.match(/<game[\s>]/g)?.length ?? 0
  const folders = text.match(/<folder[\s>]/g)?.length ?? 0
  return games + folders
}

/** List the system directories on a card, with entry counts. */
export async function scanSystems(cardRoot: string): Promise<SystemInfo[]> {
  let dirents
  try {
    dirents = await readdir(cardRoot, { withFileTypes: true })
  } catch {
    return []
  }

  const dirs = dirents
    .filter((d) => d.isDirectory() && !NON_SYSTEM_DIRS.has(d.name.toLowerCase()) && !d.name.startsWith('.'))
    .map((d) => d.name)

  const systems = await Promise.all(
    dirs.map(async (key): Promise<SystemInfo> => {
      const absPath = join(cardRoot, key)
      const gamelistPath = join(absPath, GAMELIST_NAME)

      let hasGamelist = false
      let gameCount = 0
      try {
        const buffer = await readFile(gamelistPath)
        hasGamelist = true
        gameCount = countEntriesCheaply(buffer.toString('utf8'))
      } catch {
        // No gamelist is normal for systems with no games installed.
      }

      return { key, displayName: displayNameFor(key), absPath, hasGamelist, gameCount }
    })
  )

  systems.sort((a, b) => a.displayName.localeCompare(b.displayName))
  return systems
}

/**
 * Recursively list ROM files under a system directory.
 *
 * Media and emulator-state subdirectories are skipped, which is what keeps this
 * tractable — `nes/` holds 7,744 files and `mame/` has 20+ support directories.
 * Returns posix-style paths relative to the system directory.
 */
export async function listRomFiles(systemDir: string, system: string): Promise<string[]> {
  const found: string[] = []

  async function walk(dir: string, relPrefix: string): Promise<void> {
    let dirents
    try {
      dirents = await readdir(dir, { withFileTypes: true })
    } catch {
      return
    }

    for (const entry of dirents) {
      const name = entry.name
      if (name.startsWith('.')) continue

      if (entry.isDirectory()) {
        if (NON_ROM_SUBDIRS.has(name.toLowerCase())) continue
        await walk(join(dir, name), relPrefix ? `${relPrefix}/${name}` : name)
        continue
      }

      if (!looksLikeRom(system, name)) continue
      found.push(relPrefix ? `${relPrefix}/${name}` : name)
    }
  }

  await walk(systemDir, '')
  return found
}

export interface LoadedSystem {
  doc: GamelistDocument
  index: GameIndexItem[]
  convention: MediaConvention
  withArtCount: number
}

/**
 * Open one system: parse its gamelist and check which ROMs and art files exist.
 *
 * Existence checks run against a directory listing rather than one stat per entry,
 * because a system can hold thousands of games and per-file stats over a card reader
 * are slow.
 */
export async function loadSystem(cardRoot: string, system: string): Promise<LoadedSystem> {
  const systemDir = join(cardRoot, system)
  const gamelistPath = join(systemDir, GAMELIST_NAME)

  let doc: GamelistDocument
  try {
    const buffer = await readFile(gamelistPath)
    const { text, hasBom } = decodeSource(buffer)
    doc = parseGamelist(text, hasBom, system, gamelistPath)
  } catch {
    // A system with ROMs but no gamelist is a normal starting state.
    doc = parseGamelist('', false, system, gamelistPath)
  }

  const convention = inferMediaConvention(doc.entries)

  const romFiles = new Set(await listRomFiles(systemDir, system))
  const mediaFiles = await listMediaFiles(systemDir)

  let withArtCount = 0
  const index: GameIndexItem[] = doc.entries.map((entry) => {
    const rel = normalizeRelPath(entry.path)
    const image = entry.known.image ? normalizeRelPath(entry.known.image) : ''
    const hasImage = image !== '' && mediaFiles.has(image.toLowerCase())
    if (hasImage) withArtCount++

    const dir = posix.dirname(rel)
    return {
      id: entry.id,
      kind: entry.kind,
      name: entry.known.name ?? posix.basename(rel),
      path: entry.path,
      group: dir === '.' ? '' : dir,
      hasImage,
      romExists: entry.kind === 'folder' ? true : romFiles.has(rel)
    }
  })

  return { doc, index, convention, withArtCount }
}

/**
 * List every file inside a system's media directories, lowercased for
 * case-insensitive comparison against gamelist paths.
 *
 * Comparison is case-insensitive because the card's FAT filesystem is, and matching
 * case-sensitively would report thousands of false "broken image" issues.
 */
async function listMediaFiles(systemDir: string): Promise<Set<string>> {
  const files = new Set<string>()

  async function walk(dir: string, relPrefix: string, depth: number): Promise<void> {
    if (depth > 4) return
    let dirents
    try {
      dirents = await readdir(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of dirents) {
      const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name
      if (entry.isDirectory()) {
        await walk(join(dir, entry.name), rel, depth + 1)
      } else {
        files.add(rel.toLowerCase())
      }
    }
  }

  let dirents
  try {
    dirents = await readdir(systemDir, { withFileTypes: true })
  } catch {
    return files
  }

  for (const entry of dirents) {
    if (!entry.isDirectory()) continue
    if (!NON_ROM_SUBDIRS.has(entry.name.toLowerCase())) continue
    await walk(join(systemDir, entry.name), entry.name, 0)
  }

  return files
}

/**
 * Compare the gamelist against what is actually on the card.
 *
 * Everything here is derived from data `loadSystem` already gathered, so producing
 * the report costs one extra directory walk for unreferenced art rather than a
 * second full scan.
 */
export async function buildHealthReport(cardRoot: string, system: string): Promise<HealthReport> {
  const systemDir = join(cardRoot, system)
  const { doc, index } = await loadSystem(cardRoot, system)

  const issues: HealthIssue[] = []
  let reclaimableBytes = 0

  const referencedRoms = new Set<string>()
  const referencedMedia = new Set<string>()

  for (const entry of doc.entries) {
    if (entry.kind === 'game') referencedRoms.add(normalizeRelPath(entry.path).toLowerCase())
    for (const tag of ['image', 'thumbnail', 'marquee', 'video'] as const) {
      const value = entry.known[tag]
      if (value) referencedMedia.add(normalizeRelPath(value).toLowerCase())
    }
  }

  // Entries whose ROM is gone, and entries whose art is gone.
  for (const item of index) {
    if (item.kind === 'game' && !item.romExists) {
      issues.push({ kind: 'missing-rom', system, relPath: normalizeRelPath(item.path), entryId: item.id })
    }
  }
  for (const entry of doc.entries) {
    const image = entry.known.image
    if (!image) continue
    const rel = normalizeRelPath(image)
    if (!(await fileExists(resolveOnCard(systemDir, rel)))) {
      issues.push({ kind: 'broken-image', system, relPath: rel, entryId: entry.id })
    }
  }

  // ROM files nobody catalogued.
  for (const rel of await listRomFiles(systemDir, system)) {
    if (referencedRoms.has(rel.toLowerCase())) continue
    const bytes = await fileSize(join(systemDir, ...rel.split('/')))
    issues.push({ kind: 'orphan-rom', system, relPath: rel, bytes })
  }

  // Art nobody references, which is pure reclaimable space.
  for (const rel of await listMediaFiles(systemDir)) {
    if (referencedMedia.has(rel)) continue
    const bytes = await fileSize(join(systemDir, ...rel.split('/')))
    issues.push({ kind: 'unreferenced-art', system, relPath: rel, bytes })
    reclaimableBytes += bytes
  }

  return { system, issues, reclaimableBytes }
}

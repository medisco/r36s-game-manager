/**
 * The open card, and every operation that reads or changes it.
 *
 * All mutation funnels through here so the invariants hold in one place: back up
 * before the first write, write atomically, and re-derive the in-memory index from
 * the document that was actually saved rather than from what we hoped we saved.
 */

import { basename, extname, join, posix } from 'node:path'
import type {
  CardInfo,
  DeletePlan,
  GameEntry,
  GameIndexItem,
  HealthReport,
  MediaConvention,
  SaveResult,
  SystemInfo,
  TransferProgress
} from '@shared/types'
import { GAMELIST_NAME, buildHealthReport, loadSystem, scanSystems, type LoadedSystem } from './card/scan'
import { detectCards, inspectFolder } from './card/detect'
import { toPublicEntry } from './gamelist/parse'
import { appendEntry, createEntry, editEntry, removeEntry, serializeToBuffer } from './gamelist/serialize'
import { deriveImagePath, normalizeRelPath, toGamelistPath } from './gamelist/media'
import { backupGamelist, resetBackupSession } from './fs/backup'
import { writeFileAtomic } from './fs/atomic'
import { copyMediaFile, copyToCard, executeDelete, planDelete, romTargetPath, type ProgressCallback } from './fs/transfer'
import { rememberCard } from './settings'

interface OpenCard {
  info: CardInfo
  systems: SystemInfo[]
  /** Parsed systems, loaded lazily as the user opens them. */
  loaded: Map<string, LoadedSystem>
}

let card: OpenCard | null = null

export class SessionError extends Error {}

function requireCard(): OpenCard {
  if (!card) throw new SessionError('No card is open.')
  return card
}

async function requireSystem(system: string): Promise<LoadedSystem> {
  const open = requireCard()
  const cached = open.loaded.get(system)
  if (cached) return cached

  const loaded = await loadSystem(open.info.rootPath, system)
  open.loaded.set(system, loaded)
  return loaded
}

function systemDir(system: string): string {
  return join(requireCard().info.rootPath, system)
}

/** Refresh the cached SystemInfo row after its gamelist changed. */
function refreshSystemInfo(system: string, loaded: LoadedSystem): void {
  const open = requireCard()
  const row = open.systems.find((s) => s.key === system)
  if (!row) return
  row.gameCount = loaded.doc.entries.length
  row.withArtCount = loaded.withArtCount
  row.hasGamelist = true
}

// ---------------------------------------------------------------------------
// Card lifecycle
// ---------------------------------------------------------------------------

export async function findCards(): Promise<CardInfo[]> {
  return detectCards()
}

export async function openCard(rootPath: string): Promise<{ info: CardInfo; systems: SystemInfo[] }> {
  const info = await inspectFolder(rootPath)
  if (!info) throw new SessionError(`Not a readable folder: ${rootPath}`)

  const systems = await scanSystems(rootPath)

  // A new card means a new backup session; the old one's state is irrelevant.
  resetBackupSession()
  card = { info, systems, loaded: new Map() }
  rememberCard(rootPath)

  return { info, systems }
}

export function closeCard(): void {
  card = null
  resetBackupSession()
}

export function currentCard(): CardInfo | null {
  return card?.info ?? null
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

export interface OpenSystemResult {
  index: GameIndexItem[]
  convention: MediaConvention
  withArtCount: number
}

export async function openSystem(system: string): Promise<OpenSystemResult> {
  const loaded = await requireSystem(system)
  refreshSystemInfo(system, loaded)
  return { index: loaded.index, convention: loaded.convention, withArtCount: loaded.withArtCount }
}

export async function getEntry(system: string, entryId: string): Promise<GameEntry | null> {
  const loaded = await requireSystem(system)
  const entry = loaded.doc.entries.find((e) => e.id === entryId)
  return entry ? toPublicEntry(entry) : null
}

export async function getHealth(system: string): Promise<HealthReport> {
  return buildHealthReport(requireCard().info.rootPath, system)
}

/** Resolve a gamelist-relative media path to an absolute path, for the card:// protocol. */
export function resolveMedia(system: string, relPath: string): string {
  const clean = normalizeRelPath(relPath)
  return join(systemDir(system), ...clean.split('/'))
}

// ---------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------

/**
 * Persist a system's gamelist: back up once per session, then write atomically.
 *
 * Reloading afterwards is deliberate. It costs a re-parse but guarantees the index
 * the UI shows describes the bytes on the card, not an optimistic local mutation.
 */
async function persist(system: string, loaded: LoadedSystem): Promise<SaveResult> {
  const gamelistPath = join(systemDir(system), GAMELIST_NAME)

  const backupPath = await backupGamelist(gamelistPath)
  const bytesWritten = await writeFileAtomic(gamelistPath, serializeToBuffer(loaded.doc))

  const open = requireCard()
  const reloaded = await loadSystem(open.info.rootPath, system)
  open.loaded.set(system, reloaded)
  refreshSystemInfo(system, reloaded)

  return { system, backupPath, bytesWritten }
}

export async function saveEntry(
  system: string,
  entryId: string,
  edits: Readonly<Record<string, string>>
): Promise<SaveResult> {
  const loaded = await requireSystem(system)
  const index = loaded.doc.entries.findIndex((e) => e.id === entryId)
  if (index === -1) throw new SessionError(`No such entry: ${entryId}`)

  loaded.doc.entries[index] = editEntry(loaded.doc.entries[index]!, edits, loaded.doc.fingerprint, system)
  return persist(system, loaded)
}

/**
 * Attach an image to a game.
 *
 * The file is copied into whatever image directory the system already uses, mirroring
 * the ROM's folder group, and the `<image>` tag is pointed at it.
 */
export async function setArt(
  system: string,
  entryId: string,
  sourcePath: string
): Promise<{ imagePath: string; save: SaveResult }> {
  const loaded = await requireSystem(system)
  const entry = loaded.doc.entries.find((e) => e.id === entryId)
  if (!entry) throw new SessionError(`No such entry: ${entryId}`)

  const extension = extname(sourcePath) || '.png'
  const imagePath = deriveImagePath(entry.path, loaded.convention.imageDir, extension)

  await copyMediaFile(systemDir(system), sourcePath, imagePath)
  const save = await saveEntry(system, entryId, { image: imagePath })

  return { imagePath, save }
}

export interface AddRomsResult {
  added: string[]
  skipped: string[]
  save: SaveResult | null
}

/**
 * Copy ROMs onto the card and catalogue them.
 *
 * Files whose target already exists are skipped rather than overwritten, and a file
 * that is already in the gamelist is not added twice.
 */
export async function addRoms(
  system: string,
  sources: readonly string[],
  group: string,
  onProgress?: ProgressCallback
): Promise<AddRomsResult> {
  const loaded = await requireSystem(system)

  const requests = sources.map((source) => ({
    source,
    targetRel: romTargetPath(basename(source), group)
  }))

  const { copied, skipped } = await copyToCard(
    systemDir(system),
    requests,
    `add-${system}-${Date.now()}`,
    onProgress
  )
  if (copied.length === 0) return { added: [], skipped, save: null }

  const existing = new Set(loaded.doc.entries.map((e) => normalizeRelPath(e.path).toLowerCase()))

  let appended = 0
  for (const rel of copied) {
    if (existing.has(rel.toLowerCase())) continue

    const name = posix.basename(rel).replace(/\.[^.]+$/, '')
    const entry = createEntry('game', toGamelistPath(rel), { name }, loaded.doc.fingerprint, system)
    appendEntry(loaded.doc, entry)
    appended++
  }

  if (appended === 0) return { added: copied, skipped, save: null }
  const save = await persist(system, loaded)
  return { added: copied, skipped, save }
}

export async function getDeletePlan(system: string, entryId: string): Promise<DeletePlan> {
  const loaded = await requireSystem(system)
  const entry = loaded.doc.entries.find((e) => e.id === entryId)
  if (!entry) throw new SessionError(`No such entry: ${entryId}`)
  return planDelete(systemDir(system), entry, loaded.doc.entries)
}

export interface DeleteResult {
  deleted: string[]
  failed: string[]
  save: SaveResult
}

/**
 * Delete a game: its ROM, its unshared media, and its gamelist entry.
 *
 * The plan is recomputed here rather than trusting one passed in from the renderer,
 * so what gets deleted is always derived from current on-card state.
 */
export async function deleteEntry(system: string, entryId: string): Promise<DeleteResult> {
  const loaded = await requireSystem(system)
  const entry = loaded.doc.entries.find((e) => e.id === entryId)
  if (!entry) throw new SessionError(`No such entry: ${entryId}`)

  const plan = await planDelete(systemDir(system), entry, loaded.doc.entries)
  const { deleted, failed } = await executeDelete(plan)

  removeEntry(loaded.doc, entryId)
  const save = await persist(system, loaded)

  return { deleted, failed, save }
}

/** Progress events are forwarded to the renderer by the IPC layer. */
export type { TransferProgress }

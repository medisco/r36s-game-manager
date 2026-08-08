/**
 * Copying ROMs and art onto the card, and deleting them off it.
 *
 * Copies stream rather than buffer: PSX and PSP images run to gigabytes and a card
 * reader is slow, so the UI needs progress and the process needs to not hold a 4 GB
 * Buffer in memory.
 *
 * Deletes are planned before they are performed. `planDelete` reports exactly which
 * files would go and how many bytes that frees, so the confirmation dialog states
 * facts rather than intentions.
 */

import { createReadStream, createWriteStream } from 'node:fs'
import { mkdir, stat, unlink } from 'node:fs/promises'
import { dirname, join, posix } from 'node:path'
import { pipeline } from 'node:stream/promises'
import type { DeletePlan, TransferProgress } from '@shared/types'
import { MEDIA_TAGS } from '@shared/types'
import type { DocEntry } from '../gamelist/parse'
import { normalizeRelPath } from '../gamelist/media'
import { resolveOnCard } from '../card/scan'

export type ProgressCallback = (progress: TransferProgress) => void

async function sizeOf(path: string): Promise<number> {
  try {
    return (await stat(path)).size
  } catch {
    return 0
  }
}

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path)
    return true
  } catch {
    return false
  }
}

/**
 * Copy one file, reporting bytes as they land.
 *
 * `baseline` is the byte count already copied by earlier files in the same operation,
 * so progress is cumulative across a multi-file transfer.
 */
async function copyWithProgress(
  source: string,
  target: string,
  operationId: string,
  fileIndex: number,
  fileCount: number,
  baseline: number,
  totalBytes: number,
  onProgress?: ProgressCallback
): Promise<number> {
  await mkdir(dirname(target), { recursive: true })

  let copied = 0
  const read = createReadStream(source)
  const write = createWriteStream(target)

  read.on('data', (chunk: Buffer | string) => {
    copied += typeof chunk === 'string' ? Buffer.byteLength(chunk) : chunk.length
    onProgress?.({
      operationId,
      completed: fileIndex,
      total: fileCount,
      currentFile: source,
      bytesCopied: baseline + copied,
      totalBytes
    })
  })

  try {
    await pipeline(read, write)
  } catch (error) {
    // A partial file is worse than no file — the card would show a corrupt ROM.
    await unlink(target).catch(() => {})
    throw error
  }

  return copied
}

export interface CopyRequest {
  /** Absolute source path on the PC. */
  source: string
  /** Path relative to the system directory, posix style. */
  targetRel: string
}

/**
 * Copy files onto the card.
 *
 * Existing files are never silently overwritten; a request whose target exists is
 * skipped and reported, so adding a ROM twice cannot clobber the original.
 */
export async function copyToCard(
  systemDir: string,
  requests: readonly CopyRequest[],
  operationId: string,
  onProgress?: ProgressCallback
): Promise<{ copied: string[]; skipped: string[] }> {
  const sizes = await Promise.all(requests.map((r) => sizeOf(r.source)))
  const totalBytes = sizes.reduce((sum, n) => sum + n, 0)

  const copied: string[] = []
  const skipped: string[] = []
  let baseline = 0

  for (let i = 0; i < requests.length; i++) {
    const request = requests[i]!
    const target = resolveOnCard(systemDir, request.targetRel)

    if (await exists(target)) {
      skipped.push(request.targetRel)
      baseline += sizes[i]!
      continue
    }

    const bytes = await copyWithProgress(
      request.source,
      target,
      operationId,
      i,
      requests.length,
      baseline,
      totalBytes,
      onProgress
    )
    baseline += bytes
    copied.push(request.targetRel)
  }

  onProgress?.({
    operationId,
    completed: requests.length,
    total: requests.length,
    currentFile: '',
    bytesCopied: totalBytes,
    totalBytes
  })

  return { copied, skipped }
}

/**
 * Copy a file to the card, replacing whatever is there.
 *
 * Used for art, where replacing the box shot is the whole point. ROMs go through
 * `copyToCard`, which refuses to overwrite.
 */
export async function copyMediaFile(systemDir: string, source: string, targetRel: string): Promise<number> {
  const target = resolveOnCard(systemDir, targetRel)
  await mkdir(dirname(target), { recursive: true })

  const read = createReadStream(source)
  const write = createWriteStream(target)
  try {
    await pipeline(read, write)
  } catch (error) {
    await unlink(target).catch(() => {})
    throw error
  }
  return sizeOf(target)
}

/**
 * Work out what deleting an entry would remove.
 *
 * Media referenced by another entry is excluded — shared art is rare but real, and
 * deleting a game should not blank out its sibling.
 */
export async function planDelete(
  systemDir: string,
  entry: DocEntry,
  allEntries: readonly DocEntry[]
): Promise<DeletePlan> {
  const romRel = entry.kind === 'game' ? normalizeRelPath(entry.path) : null
  const romPath = romRel ? resolveOnCard(systemDir, romRel) : null

  // Count how many entries reference each media path, so shared files are spared.
  const referenceCounts = new Map<string, number>()
  for (const other of allEntries) {
    for (const tag of MEDIA_TAGS) {
      const value = other.known[tag]
      if (!value) continue
      const key = normalizeRelPath(value).toLowerCase()
      referenceCounts.set(key, (referenceCounts.get(key) ?? 0) + 1)
    }
  }

  const mediaPaths: string[] = []
  for (const tag of MEDIA_TAGS) {
    const value = entry.known[tag]
    if (!value) continue
    const rel = normalizeRelPath(value)
    if ((referenceCounts.get(rel.toLowerCase()) ?? 0) > 1) continue

    const abs = resolveOnCard(systemDir, rel)
    if (await exists(abs)) mediaPaths.push(abs)
  }

  let totalBytes = 0
  if (romPath && (await exists(romPath))) totalBytes += await sizeOf(romPath)
  for (const path of mediaPaths) totalBytes += await sizeOf(path)

  return {
    entryId: entry.id,
    romPath: romPath && (await exists(romPath)) ? romPath : null,
    mediaPaths,
    totalBytes
  }
}

/**
 * Carry out a delete plan.
 *
 * Failures are collected rather than thrown so one locked file does not abort the
 * rest; the caller reports what survived.
 */
export async function executeDelete(plan: DeletePlan): Promise<{ deleted: string[]; failed: string[] }> {
  const targets = [...(plan.romPath ? [plan.romPath] : []), ...plan.mediaPaths]

  const deleted: string[] = []
  const failed: string[] = []

  for (const target of targets) {
    try {
      await unlink(target)
      deleted.push(target)
    } catch {
      failed.push(target)
    }
  }

  return { deleted, failed }
}

/** Build the on-card destination for a ROM being added to a system. */
export function romTargetPath(fileName: string, group: string): string {
  return group ? posix.join(group, fileName) : fileName
}

/** Absolute path helper for callers that only hold a card root and system key. */
export function systemDirFor(cardRoot: string, system: string): string {
  return join(cardRoot, system)
}

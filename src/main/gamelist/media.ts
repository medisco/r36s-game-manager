/**
 * Where a system keeps its box art.
 *
 * There is no single answer, even on one card: `psx` uses `./images/`, `gba` and
 * `snes` use `./downloaded_images/`, `megadrive` uses `./media/images/`. Rather than
 * guess, read the existing `<image>` values and follow whatever the system already
 * does — new art then lands beside the old instead of starting a fourth convention.
 */

import { posix } from 'node:path'
import type { MediaConvention } from '@shared/types'
import type { DocEntry } from './parse'

/** Used only when a system has no arts at all to learn from. */
export const FALLBACK_IMAGE_DIR = 'images'

/** Normalise a gamelist path value to a clean relative posix path. */
export function normalizeRelPath(value: string): string {
  let v = value.trim().replace(/\\/g, '/')
  if (v.startsWith('./')) v = v.slice(2)
  while (v.startsWith('/')) v = v.slice(1)
  return v
}

/** Re-apply the `./` prefix that gamelists conventionally use. */
export function toGamelistPath(relPath: string): string {
  return `./${normalizeRelPath(relPath)}`
}

/**
 * Infer the image directory for a system from its entries.
 *
 * Takes the most common leading directory across all `<image>` values. For nested
 * conventions like `media/images/folder/foo.png` the *shared* prefix is what matters,
 * so paths are compared by their first one or two segments.
 */
export function inferMediaConvention(entries: readonly DocEntry[]): MediaConvention {
  const counts = new Map<string, number>()
  let total = 0

  for (const entry of entries) {
    const image = entry.known.image
    if (!image) continue

    const rel = normalizeRelPath(image)
    const dir = posix.dirname(rel)
    if (dir === '.' || dir === '') continue

    // `media/images/# Japan #/x.png` should count as `media/images`, not the group.
    const segments = dir.split('/')
    const head = segments[0] === 'media' && segments.length > 1 ? `media/${segments[1]}` : segments[0]!

    counts.set(head, (counts.get(head) ?? 0) + 1)
    total++
  }

  if (total === 0) {
    return { imageDir: FALLBACK_IMAGE_DIR, confidence: 0, isFallback: true }
  }

  let best = FALLBACK_IMAGE_DIR
  let bestCount = 0
  for (const [dir, count] of counts) {
    if (count > bestCount) {
      best = dir
      bestCount = count
    }
  }

  return { imageDir: best, confidence: bestCount / total, isFallback: false }
}

/**
 * Work out where a game's art should live.
 *
 * ROMs inside a folder group keep that grouping in the media tree — a ROM at
 * `./# Japan #/Acrobat Kid (Japan).zip` gets art at
 * `./downloaded_images/# Japan #/Acrobat Kid (Japan).png`, which is exactly what the
 * existing entries on the card do.
 */
export function deriveImagePath(romPath: string, imageDir: string, extension: string): string {
  const rel = normalizeRelPath(romPath)
  const group = posix.dirname(rel)
  const base = posix.basename(rel).replace(/\.[^.]+$/, '')

  const ext = extension.startsWith('.') ? extension.slice(1) : extension
  const fileName = `${base}.${ext.toLowerCase()}`

  const dir = group === '.' || group === '' ? imageDir : posix.join(imageDir, group)
  return toGamelistPath(posix.join(dir, fileName))
}

/**
 * Atomic file writes.
 *
 * A gamelist is a single file describing thousands of games. Writing it in place means
 * a pulled card reader or a crash mid-write leaves a truncated file and a system that
 * shows nothing on the console. Writing to a temporary file and renaming makes the
 * swap atomic on every filesystem we care about, including the card's FAT32.
 *
 * The temp file must live in the same directory as the target: rename is only atomic
 * within a filesystem, and the card is a different filesystem from the OS temp dir.
 */

import { rename, unlink, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

let counter = 0

function tempPathFor(target: string): string {
  counter = (counter + 1) % 100_000
  const unique = `${process.pid}-${Date.now().toString(36)}-${counter}`
  return join(dirname(target), `.${unique}.tmp`)
}

/**
 * Write `data` to `target`, replacing it atomically.
 *
 * Throws if the write fails, after making a best effort to remove the temp file so a
 * failure does not litter the card.
 */
export async function writeFileAtomic(target: string, data: Buffer | string): Promise<number> {
  const temp = tempPathFor(target)
  const buffer = typeof data === 'string' ? Buffer.from(data, 'utf8') : data

  try {
    await writeFile(temp, buffer)
    await rename(temp, target)
    return buffer.byteLength
  } catch (error) {
    await unlink(temp).catch(() => {
      // The temp file may never have been created; nothing to clean up.
    })
    throw error
  }
}

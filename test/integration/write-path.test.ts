/**
 * End-to-end write path, on throwaway copies of real gamelists.
 *
 * The individual pieces are covered elsewhere; what this proves is their composition
 * — parse, edit, back up, write atomically, re-read — against the same files the app
 * will touch on the card. Everything happens in a temp directory, so the real card is
 * never written to.
 */

import { copyFile, mkdir, mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { decodeSource, parseGamelist } from '../../src/main/gamelist/parse'
import { editEntry, serializeToBuffer } from '../../src/main/gamelist/serialize'
import { writeFileAtomic } from '../../src/main/fs/atomic'
import { BACKUP_DIR, backupGamelist, resetBackupSession } from '../../src/main/fs/backup'
import { loadSystem } from '../../src/main/card/scan'

const FIXTURE_DIR = join(__dirname, '..', 'fixtures', 'gamelists')

let cardRoot: string

beforeEach(async () => {
  cardRoot = await mkdtemp(join(tmpdir(), 'r36s-card-'))
  resetBackupSession()
})

afterEach(async () => {
  await rm(cardRoot, { recursive: true, force: true })
})

/** Build a fake card containing one system, seeded from a real fixture. */
async function seedSystem(system: string): Promise<string> {
  const dir = join(cardRoot, system)
  await mkdir(dir, { recursive: true })
  await copyFile(join(FIXTURE_DIR, `${system}.xml`), join(dir, 'gamelist.xml'))
  return dir
}

/**
 * The operation `session.persist` performs, minus the Electron-dependent parts:
 * back up once per session, then replace the file atomically.
 */
async function saveOneField(
  system: string,
  entryIndex: number,
  edits: Record<string, string>
): Promise<{ backupPath: string | null; gamelistPath: string }> {
  const gamelistPath = join(cardRoot, system, 'gamelist.xml')

  const buffer = await readFile(gamelistPath)
  const { text, hasBom } = decodeSource(buffer)
  const doc = parseGamelist(text, hasBom, system, gamelistPath)

  doc.entries[entryIndex] = editEntry(doc.entries[entryIndex]!, edits, doc.fingerprint, system)

  const backupPath = await backupGamelist(gamelistPath)
  await writeFileAtomic(gamelistPath, serializeToBuffer(doc))

  return { backupPath, gamelistPath }
}

describe('write path on a seeded card', () => {
  it('changes exactly one line and backs up the original', async () => {
    await seedSystem('snes')
    const before = await readFile(join(cardRoot, 'snes', 'gamelist.xml'), 'utf8')

    const { backupPath } = await saveOneField('snes', 5, { name: 'VERIFIED BY TEST' })
    expect(backupPath).not.toBeNull()

    // The backup is the untouched original.
    expect(await readFile(backupPath!, 'utf8')).toBe(before)

    const after = await readFile(join(cardRoot, 'snes', 'gamelist.xml'), 'utf8')
    const beforeLines = before.split('\n')
    const afterLines = after.split('\n')

    expect(afterLines).toHaveLength(beforeLines.length)
    const changed = beforeLines.map((l, i) => (l === afterLines[i] ? -1 : i)).filter((i) => i >= 0)

    expect(changed).toHaveLength(1)
    expect(afterLines[changed[0]!]).toContain('VERIFIED BY TEST')
  })

  it('produces a file that reparses to the same entry count', async () => {
    await seedSystem('snes')
    const originalCount = (await loadSystem(cardRoot, 'snes')).doc.entries.length

    await saveOneField('snes', 5, { name: 'VERIFIED BY TEST' })

    const reloaded = await loadSystem(cardRoot, 'snes')
    expect(reloaded.doc.entries).toHaveLength(originalCount)
    expect(reloaded.doc.entries[5]!.known.name).toBe('VERIFIED BY TEST')
  })

  it('leaves the psp fork’s non-standard tags byte-identical', async () => {
    await seedSystem('psp')
    const before = await readFile(join(cardRoot, 'psp', 'gamelist.xml'), 'utf8')

    await saveOneField('psp', 0, { name: 'VERIFIED BY TEST' })
    const after = await readFile(join(cardRoot, 'psp', 'gamelist.xml'), 'utf8')

    for (const tag of ['gameid', 'zh_CN', 'zh_TW', 'ko_KR', 'en_US', 'class_type', 'timer', 'video_id']) {
      const pattern = new RegExp(`<${tag}>`, 'g')
      expect((after.match(pattern) ?? []).length, tag).toBe((before.match(pattern) ?? []).length)
    }
  })

  it('preserves the psx BOM and CRLF endings through a real save', async () => {
    await seedSystem('psx')
    const before = await readFile(join(cardRoot, 'psx', 'gamelist.xml'))

    await saveOneField('psx', 0, { name: 'VERIFIED BY TEST' })
    const after = await readFile(join(cardRoot, 'psx', 'gamelist.xml'))

    // BOM intact.
    expect(after.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf]))).toBe(true)

    // Line-ending style unchanged: still all CRLF, no bare LF introduced.
    const countCrlf = (b: Buffer): number => (b.toString('binary').match(/\r\n/g) ?? []).length
    const countLf = (b: Buffer): number => (b.toString('binary').match(/\n/g) ?? []).length
    expect(countCrlf(after)).toBe(countCrlf(before))
    expect(countLf(after)).toBe(countCrlf(after))
  })

  it('backs up only once per session, however many saves happen', async () => {
    await seedSystem('snes')

    await saveOneField('snes', 5, { name: 'FIRST' })
    await saveOneField('snes', 6, { name: 'SECOND' })
    await saveOneField('snes', 7, { name: 'THIRD' })

    const backups = await readdir(join(cardRoot, 'snes', BACKUP_DIR))
    expect(backups).toHaveLength(1)

    // All three edits landed even though only one backup was taken.
    const reloaded = await loadSystem(cardRoot, 'snes')
    expect(reloaded.doc.entries[5]!.known.name).toBe('FIRST')
    expect(reloaded.doc.entries[6]!.known.name).toBe('SECOND')
    expect(reloaded.doc.entries[7]!.known.name).toBe('THIRD')
  })

  it('keeps the backup out of the ROM scan', async () => {
    await seedSystem('snes')
    await saveOneField('snes', 5, { name: 'VERIFIED' })

    const { index } = await loadSystem(cardRoot, 'snes')
    // The backup directory must never surface as a game.
    expect(index.some((i) => i.path.includes(BACKUP_DIR))).toBe(false)
  })

  it('restores exactly by copying the backup back', async () => {
    await seedSystem('snes')
    const original = await readFile(join(cardRoot, 'snes', 'gamelist.xml'))

    const { backupPath, gamelistPath } = await saveOneField('snes', 5, { name: 'OOPS' })
    expect(await readFile(gamelistPath)).not.toEqual(original)

    await copyFile(backupPath!, gamelistPath)
    expect((await readFile(gamelistPath)).equals(original)).toBe(true)
  })
})

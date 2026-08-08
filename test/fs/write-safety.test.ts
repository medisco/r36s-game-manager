/**
 * The write path: atomic replacement and session backups.
 *
 * These run against a real temp directory rather than a mocked fs, because the
 * behaviour worth testing — rename semantics, backup pruning order — is exactly the
 * behaviour a mock would fake.
 */

import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { writeFileAtomic } from '../../src/main/fs/atomic'
import { BACKUP_DIR, MAX_BACKUPS, backupGamelist, listBackups, resetBackupSession } from '../../src/main/fs/backup'

let workDir: string

beforeEach(async () => {
  workDir = await mkdtemp(join(tmpdir(), 'r36s-test-'))
  resetBackupSession()
})

afterEach(async () => {
  await rm(workDir, { recursive: true, force: true })
})

describe('writeFileAtomic', () => {
  it('creates a file that did not exist', async () => {
    const target = join(workDir, 'gamelist.xml')
    const bytes = await writeFileAtomic(target, '<gameList />')

    expect(bytes).toBe(12)
    expect(await readFile(target, 'utf8')).toBe('<gameList />')
  })

  it('replaces existing content', async () => {
    const target = join(workDir, 'gamelist.xml')
    await writeFile(target, 'old')
    await writeFileAtomic(target, 'new')

    expect(await readFile(target, 'utf8')).toBe('new')
  })

  it('leaves no temporary files behind', async () => {
    const target = join(workDir, 'gamelist.xml')
    await writeFileAtomic(target, 'content')

    const leftovers = (await readdir(workDir)).filter((n) => n.endsWith('.tmp'))
    expect(leftovers).toHaveLength(0)
  })

  it('preserves bytes exactly, including a BOM and CRLF', async () => {
    const target = join(workDir, 'gamelist.xml')
    const payload = Buffer.from('﻿<gameList>\r\n</gameList>\r\n', 'utf8')

    await writeFileAtomic(target, payload)
    expect((await readFile(target)).equals(payload)).toBe(true)
  })

  it('rejects when the target directory does not exist', async () => {
    await expect(writeFileAtomic(join(workDir, 'nope', 'x.xml'), 'data')).rejects.toThrow()
  })
})

describe('backupGamelist', () => {
  async function makeGamelist(system: string, content = '<gameList />'): Promise<string> {
    const dir = join(workDir, system)
    await mkdir(dir, { recursive: true })
    const path = join(dir, 'gamelist.xml')
    await writeFile(path, content)
    return path
  }

  it('copies the original on first call', async () => {
    const path = await makeGamelist('snes', '<gameList>original</gameList>')
    const backup = await backupGamelist(path)

    expect(backup).not.toBeNull()
    expect(await readFile(backup!, 'utf8')).toBe('<gameList>original</gameList>')
  })

  it('does not back up a second time in the same session', async () => {
    const path = await makeGamelist('snes')

    expect(await backupGamelist(path)).not.toBeNull()
    expect(await backupGamelist(path)).toBeNull()

    const backups = await listBackups(join(workDir, 'snes'))
    expect(backups).toHaveLength(1)
  })

  it('backs up again after the session resets', async () => {
    const path = await makeGamelist('snes')
    await backupGamelist(path, new Date('2026-08-08T10:00:00Z'))
    resetBackupSession()
    await backupGamelist(path, new Date('2026-08-08T11:00:00Z'))

    expect(await listBackups(join(workDir, 'snes'))).toHaveLength(2)
  })

  it('treats each system independently', async () => {
    const snes = await makeGamelist('snes')
    const psx = await makeGamelist('psx')

    expect(await backupGamelist(snes)).not.toBeNull()
    expect(await backupGamelist(psx)).not.toBeNull()
  })

  it('returns null when there is nothing to back up yet', async () => {
    const dir = join(workDir, 'newsystem')
    await mkdir(dir, { recursive: true })

    expect(await backupGamelist(join(dir, 'gamelist.xml'))).toBeNull()
  })

  it('prunes to MAX_BACKUPS, keeping the newest', async () => {
    const path = await makeGamelist('snes')

    for (let i = 0; i < MAX_BACKUPS + 5; i++) {
      resetBackupSession()
      // Distinct timestamps so ordering is unambiguous.
      await backupGamelist(path, new Date(Date.UTC(2026, 0, 1, 0, i, 0)))
    }

    const backups = await listBackups(join(workDir, 'snes'))
    expect(backups).toHaveLength(MAX_BACKUPS)

    // listBackups returns newest first; the newest minute must survive.
    expect(backups[0]).toContain('T00-14-00')
  })

  it('writes backups into the system directory so they travel with the card', async () => {
    const path = await makeGamelist('snes')
    await backupGamelist(path)

    const contents = await readdir(join(workDir, 'snes'))
    expect(contents).toContain(BACKUP_DIR)
  })
})

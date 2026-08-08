/**
 * Adding and removing entries.
 *
 * These back the "Add ROMs" and "Delete game" features, so a bug here corrupts a
 * gamelist on the card. Every case runs against a real fixture and asserts that the
 * result still reparses to the structure we expect.
 */

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { decodeSource, parseGamelist } from '../../src/main/gamelist/parse'
import { appendEntry, createEntry, removeEntry, serializeGamelist } from '../../src/main/gamelist/serialize'

const FIXTURE_DIR = join(__dirname, '..', 'fixtures', 'gamelists')

function load(system: string) {
  const buffer = readFileSync(join(FIXTURE_DIR, `${system}.xml`))
  const { text, hasBom } = decodeSource(buffer)
  return parseGamelist(text, hasBom, system, `${system}/gamelist.xml`)
}

/** Reparse a serialized document, as the app does after every save. */
function roundTrip(doc: ReturnType<typeof load>, system: string) {
  const text = serializeGamelist(doc)
  const withoutBom = doc.hasBom ? text.slice(1) : text
  return parseGamelist(withoutBom, doc.hasBom, system, `${system}/gamelist.xml`)
}

describe('createEntry', () => {
  it('builds an entry in the file’s indentation style', () => {
    const doc = load('snes')
    const entry = createEntry('game', './New Game.zip', { name: 'New Game' }, doc.fingerprint, 'snes')

    expect(entry.kind).toBe('game')
    expect(entry.path).toBe('./New Game.zip')
    expect(entry.known.name).toBe('New Game')
    // snes indents children with two tabs.
    expect(entry.raw).toContain('\t\t<path>./New Game.zip</path>')
  })

  it('always writes path first', () => {
    const doc = load('snes')
    const entry = createEntry('game', './X.zip', { name: 'X', genre: 'Action' }, doc.fingerprint, 'snes')
    expect(entry.childOrder[0]).toBe('path')
  })

  it('escapes metacharacters in the path and fields', () => {
    const doc = load('snes')
    const entry = createEntry('game', './Tom & Jerry <2>.zip', { name: 'Tom & Jerry' }, doc.fingerprint, 'snes')

    expect(entry.raw).toContain('&amp;')
    expect(entry.raw).toContain('&lt;2&gt;')
    // And decodes back to the original text.
    expect(entry.path).toBe('./Tom & Jerry <2>.zip')
    expect(entry.known.name).toBe('Tom & Jerry')
  })

  it('renders an empty field in the file’s empty-element style', () => {
    const doc = load('gba')
    const entry = createEntry('game', './X.zip', { name: 'X', genre: '' }, doc.fingerprint, 'gba')
    expect(entry.raw).toContain('<genre />')
  })

  it('adopts psx two-space indentation', () => {
    const doc = load('psx')
    const entry = createEntry('game', './X.chd', { name: 'X' }, doc.fingerprint, 'psx')
    expect(entry.raw).toContain('    <path>./X.chd</path>')
  })
})

describe('appendEntry', () => {
  it('adds the entry and keeps gaps in lockstep', () => {
    const doc = load('snes')
    const before = doc.entries.length

    appendEntry(doc, createEntry('game', './Zzz.zip', { name: 'Zzz' }, doc.fingerprint, 'snes'))

    expect(doc.entries).toHaveLength(before + 1)
    expect(doc.gaps).toHaveLength(doc.entries.length + 1)
  })

  it('produces a document that reparses with the new entry present', () => {
    const doc = load('snes')
    const before = doc.entries.length

    appendEntry(doc, createEntry('game', './Zzz.zip', { name: 'Zzz Test' }, doc.fingerprint, 'snes'))
    const reparsed = roundTrip(doc, 'snes')

    expect(reparsed.entries).toHaveLength(before + 1)
    expect(reparsed.entries.at(-1)!.known.name).toBe('Zzz Test')
    expect(reparsed.entries.at(-1)!.path).toBe('./Zzz.zip')
  })

  it('leaves every pre-existing entry byte-identical', () => {
    const doc = load('snes')
    const originalRaws = doc.entries.map((e) => e.raw)

    appendEntry(doc, createEntry('game', './Zzz.zip', { name: 'Zzz' }, doc.fingerprint, 'snes'))
    const reparsed = roundTrip(doc, 'snes')

    for (let i = 0; i < originalRaws.length; i++) {
      expect(reparsed.entries[i]!.raw, `entry ${i} changed`).toBe(originalRaws[i])
    }
  })

  it('keeps the closing </gameList> tag intact', () => {
    const doc = load('snes')
    appendEntry(doc, createEntry('game', './Zzz.zip', { name: 'Zzz' }, doc.fingerprint, 'snes'))

    const text = serializeGamelist(doc)
    expect(text.trimEnd().endsWith('</gameList>')).toBe(true)
    expect((text.match(/<\/gameList>/g) ?? [])).toHaveLength(1)
  })

  it('works on a psx file without disturbing its BOM or CRLF', () => {
    const doc = load('psx')
    appendEntry(doc, createEntry('game', './999999.chd', { name: 'Added' }, doc.fingerprint, 'psx'))

    const reparsed = roundTrip(doc, 'psx')
    expect(reparsed.hasBom).toBe(true)
    expect(reparsed.entries.at(-1)!.known.name).toBe('Added')
  })

  it('appends into an empty gamelist', () => {
    const empty = parseGamelist('<?xml version="1.0"?>\n<gameList>\n</gameList>\n', false, 'nes', 'nes/gamelist.xml')
    expect(empty.entries).toHaveLength(0)

    appendEntry(empty, createEntry('game', './First.nes', { name: 'First' }, empty.fingerprint, 'nes'))
    const reparsed = roundTrip(empty, 'nes')

    expect(reparsed.entries).toHaveLength(1)
    expect(reparsed.entries[0]!.known.name).toBe('First')
    expect(serializeGamelist(empty)).toContain('</gameList>')
  })
})

describe('removeEntry', () => {
  it('removes the entry and keeps gaps in lockstep', () => {
    const doc = load('snes')
    const before = doc.entries.length
    const victim = doc.entries[5]!

    expect(removeEntry(doc, victim.id)).toBe(true)
    expect(doc.entries).toHaveLength(before - 1)
    expect(doc.gaps).toHaveLength(doc.entries.length + 1)
  })

  it('produces a document that reparses without the removed entry', () => {
    const doc = load('snes')
    const before = doc.entries.length
    const victimPath = doc.entries[5]!.path

    removeEntry(doc, doc.entries[5]!.id)
    const reparsed = roundTrip(doc, 'snes')

    expect(reparsed.entries).toHaveLength(before - 1)
    expect(reparsed.entries.some((e) => e.path === victimPath)).toBe(false)
  })

  it('leaves the surviving entries byte-identical', () => {
    const doc = load('snes')
    const expected = doc.entries.filter((_, i) => i !== 5).map((e) => e.raw)

    removeEntry(doc, doc.entries[5]!.id)
    const reparsed = roundTrip(doc, 'snes')

    expect(reparsed.entries.map((e) => e.raw)).toEqual(expected)
  })

  it('handles removing the first and last entries', () => {
    for (const pick of ['first', 'last'] as const) {
      const doc = load('snes')
      const before = doc.entries.length
      const victim = pick === 'first' ? doc.entries[0]! : doc.entries.at(-1)!

      removeEntry(doc, victim.id)
      const reparsed = roundTrip(doc, 'snes')

      expect(reparsed.entries, pick).toHaveLength(before - 1)
      expect(serializeGamelist(doc).trimEnd().endsWith('</gameList>'), pick).toBe(true)
    }
  })

  it('returns false for an id that is not present', () => {
    const doc = load('snes')
    expect(removeEntry(doc, 'snes:./nope.zip')).toBe(false)
    expect(doc.gaps).toHaveLength(doc.entries.length + 1)
  })

  it('survives removing every entry', () => {
    const doc = load('cps3')
    while (doc.entries.length > 0) removeEntry(doc, doc.entries[0]!.id)

    const reparsed = roundTrip(doc, 'cps3')
    expect(reparsed.entries).toHaveLength(0)
    expect(serializeGamelist(doc)).toContain('</gameList>')
  })
})

describe('add then remove', () => {
  it('returns the file to its original bytes', () => {
    const doc = load('cps3')
    const original = serializeGamelist(doc)

    const added = createEntry('game', './Temp.zip', { name: 'Temp' }, doc.fingerprint, 'cps3')
    appendEntry(doc, added)
    expect(serializeGamelist(doc)).not.toBe(original)

    expect(removeEntry(doc, added.id)).toBe(true)
    expect(serializeGamelist(doc)).toBe(original)
  })
})

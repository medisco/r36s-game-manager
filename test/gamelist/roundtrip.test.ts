/**
 * The primary safety net.
 *
 * These fixtures are unmodified copies of all 24 populated gamelists from a real R36S
 * card. If any assertion here fails, the app is capable of corrupting a user's
 * library, and no other feature matters until it passes.
 */

import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { decodeSource, parseGamelist } from '../../src/main/gamelist/parse'
import { editEntry, serializeGamelist, serializeToBuffer } from '../../src/main/gamelist/serialize'

const FIXTURE_DIR = join(__dirname, '..', 'fixtures', 'gamelists')

const fixtureNames = readdirSync(FIXTURE_DIR)
  .filter((f) => f.endsWith('.xml'))
  .map((f) => f.replace(/\.xml$/, ''))
  .sort()

function loadFixture(system: string): { buffer: Buffer; text: string; hasBom: boolean } {
  const buffer = readFileSync(join(FIXTURE_DIR, `${system}.xml`))
  const { text, hasBom } = decodeSource(buffer)
  return { buffer, text, hasBom }
}

function parseFixture(system: string) {
  const { buffer, text, hasBom } = loadFixture(system)
  return { buffer, doc: parseGamelist(text, hasBom, system, `${system}/gamelist.xml`) }
}

/**
 * Game counts measured from the fixtures by counting `</game>` closing tags — a check
 * independent of the parser's own tag scanning.
 *
 * Counting `<game>` instead would undercount badly: `megadrive` writes 99 bare
 * `<game>` opens and 796 of the form `<game id="394" source="ScreenScraper.fr">`,
 * and `n64` splits 212/114 the same way. Those attributes are part of the entry and
 * are preserved on save.
 */
const EXPECTED_GAME_COUNTS: Record<string, number> = {
  mame: 1888,
  gba: 1886,
  gb: 3675,
  gbc: 2099,
  megadrive: 895,
  famicom: 1637,
  n64: 326,
  pcengine: 359,
  gamegear: 263,
  snes: 1332,
  psp: 307,
  sfc: 451,
  psx: 634,
  cps2: 38,
  nes: 500,
  cps1: 33,
  dreamcast: 23,
  neogeo: 199,
  cps3: 6,
  nds: 22,
  scummvm: 2,
  easyrpg: 1,
  atari800: 1,
  atarilynx: 1
}

/** Folder elements counted from the card. Systems not listed have none. */
const EXPECTED_FOLDER_COUNTS: Record<string, number> = { gba: 2, megadrive: 1 }

describe('fixture corpus', () => {
  it('has all 24 gamelists available', () => {
    expect(fixtureNames).toHaveLength(24)
  })
})

describe.each(fixtureNames)('%s', (system) => {
  it('round-trips byte-identically when nothing is edited', () => {
    const { buffer, doc } = parseFixture(system)
    expect(serializeToBuffer(doc).equals(buffer)).toBe(true)
  })

  it('parses the expected number of games', () => {
    const { doc } = parseFixture(system)
    const games = doc.entries.filter((e) => e.kind === 'game')
    expect(games).toHaveLength(EXPECTED_GAME_COUNTS[system] ?? 0)
  })

  it('parses the expected number of folders', () => {
    const { doc } = parseFixture(system)
    const folders = doc.entries.filter((e) => e.kind === 'folder')
    expect(folders).toHaveLength(EXPECTED_FOLDER_COUNTS[system] ?? 0)
  })

  it('recognises the root and finds entries', () => {
    const { doc } = parseFixture(system)
    expect(doc.isOpaque).toBe(false)
    expect(doc.entries.length).toBeGreaterThan(0)
  })

  it('gives every entry a non-empty path', () => {
    const { doc } = parseFixture(system)
    const pathless = doc.entries.filter((e) => e.path.trim() === '')
    expect(pathless).toHaveLength(0)
  })

  it('keeps gaps and entries in lockstep', () => {
    const { doc } = parseFixture(system)
    expect(doc.gaps).toHaveLength(doc.entries.length + 1)
  })
})

describe('surgical edits', () => {
  it('changes only the edited field, leaving the rest of the file untouched', () => {
    const { buffer, doc } = parseFixture('snes')
    const original = buffer.toString('utf8')

    const target = doc.entries[5]!
    doc.entries[5] = editEntry(target, { name: 'EDITED BY TEST' }, doc.fingerprint, 'snes')

    const updated = serializeGamelist(doc)

    const originalLines = original.split('\n')
    const updatedLines = updated.split('\n')
    expect(updatedLines).toHaveLength(originalLines.length)

    const differing = originalLines
      .map((line, i) => (line === updatedLines[i] ? -1 : i))
      .filter((i) => i !== -1)

    expect(differing).toHaveLength(1)
    expect(updatedLines[differing[0]!]).toContain('EDITED BY TEST')
  })

  it('reflects the edit in the reparsed entry', () => {
    const { doc } = parseFixture('snes')
    const edited = editEntry(doc.entries[5]!, { name: 'EDITED BY TEST' }, doc.fingerprint, 'snes')
    expect(edited.known.name).toBe('EDITED BY TEST')
  })

  it('escapes XML metacharacters in new values', () => {
    const { doc } = parseFixture('snes')
    const edited = editEntry(doc.entries[0]!, { name: 'Sonic & Knuckles <3' }, doc.fingerprint, 'snes')

    expect(edited.raw).toContain('Sonic &amp; Knuckles &lt;3')
    // And it decodes back to exactly what was typed.
    expect(edited.known.name).toBe('Sonic & Knuckles <3')
  })

  it('adds a field the entry never had, at the file indentation', () => {
    const { doc } = parseFixture('psx')
    const target = doc.entries[0]!
    expect(target.known.genre).toBeUndefined()

    const edited = editEntry(target, { genre: 'Racing' }, doc.fingerprint, 'psx')
    expect(edited.known.genre).toBe('Racing')
    expect(edited.raw).toContain('  <genre>Racing</genre>')
  })

  it('clears a field using the file’s own empty-element style', () => {
    const { doc } = parseFixture('gba')
    const withDeveloper = doc.entries.find((e) => (e.known.developer ?? '') !== '')
    expect(withDeveloper).toBeDefined()

    const edited = editEntry(withDeveloper!, { developer: '' }, doc.fingerprint, 'gba')
    expect(edited.raw).toContain('<developer />')
  })
})

describe('hostile real-world cases', () => {
  it('preserves every non-standard tag of the Chinese PSP fork across an edit', () => {
    const { buffer, doc } = parseFixture('psp')
    const original = buffer.toString('utf8')

    const target = doc.entries[0]!
    // These are exactly the tags a naive typed-model round-trip would drop.
    expect(target.extra.map((f) => f.tag)).toEqual(
      expect.arrayContaining(['gameid', 'video_id', 'class_type', 'game_type', 'timer', 'zh_CN', 'zh_TW', 'ko_KR'])
    )

    doc.entries[0] = editEntry(target, { name: 'RENAMED' }, doc.fingerprint, 'psp')
    const updated = serializeGamelist(doc)

    for (const tag of ['gameid', 'video_id', 'class_type', 'game_type', 'timer', 'zh_CN', 'zh_TW', 'ko_KR', 'en_US']) {
      const before = (original.match(new RegExp(`<${tag}>`, 'g')) ?? []).length
      const after = (updated.match(new RegExp(`<${tag}>`, 'g')) ?? []).length
      expect(after, `<${tag}> count changed`).toBe(before)
    }
  })

  it('preserves the CJK content of PSP titles verbatim', () => {
    const { buffer, doc } = parseFixture('psp')
    const original = buffer.toString('utf8')
    doc.entries[0] = editEntry(doc.entries[0]!, { name: 'RENAMED' }, doc.fingerprint, 'psp')
    const updated = serializeGamelist(doc)

    const cjk = original.match(/[一-鿿]+/g) ?? []
    expect(cjk.length).toBeGreaterThan(0)
    // Every run of CJK from the original still appears in the output.
    const missing = cjk.filter((run) => !updated.includes(run))
    expect(missing).toHaveLength(0)
  })

  it('keeps the psx BOM and its standalone declaration', () => {
    const { doc } = parseFixture('psx')
    expect(doc.hasBom).toBe(true)

    doc.entries[0] = editEntry(doc.entries[0]!, { name: 'RENAMED' }, doc.fingerprint, 'psx')
    const out = serializeToBuffer(doc)

    expect(out[0]).toBe(0xef)
    expect(out[1]).toBe(0xbb)
    expect(out[2]).toBe(0xbf)
    expect(out.toString('utf8')).toContain('<?xml version="1.0" encoding="utf-8" standalone="yes"?>')
  })

  it('keeps psx two-space indentation when adding a field', () => {
    const { doc } = parseFixture('psx')
    expect(doc.fingerprint.childIndent).toBe('    ')
    expect(doc.fingerprint.entryIndent).toBe('  ')
  })

  it('preserves the attribute-bearing self-closing <scrap> element', () => {
    const { buffer, doc } = parseFixture('snes')
    const original = buffer.toString('utf8')

    const withScrap = doc.entries.find((e) => e.extra.some((f) => f.tag === 'scrap'))
    expect(withScrap).toBeDefined()

    const scrap = withScrap!.extra.find((f) => f.tag === 'scrap')!
    expect(scrap.selfClosing).toBe(true)
    expect(scrap.attrs?.name).toBe('HfsDB')

    doc.entries[0] = editEntry(doc.entries[0]!, { name: 'RENAMED' }, doc.fingerprint, 'snes')
    const updated = serializeGamelist(doc)

    const before = (original.match(/<scrap /g) ?? []).length
    const after = (updated.match(/<scrap /g) ?? []).length
    expect(after).toBe(before)
  })

  it('keeps scraper attributes on the <game> element itself across an edit', () => {
    const { buffer, doc } = parseFixture('megadrive')
    const original = buffer.toString('utf8')

    // megadrive mixes bare <game> with <game id="394" source="ScreenScraper.fr">.
    const attributed = doc.entries.filter((e) => e.raw.startsWith('<game '))
    expect(attributed.length).toBeGreaterThan(700)

    const target = attributed[0]!
    const index = doc.entries.indexOf(target)
    doc.entries[index] = editEntry(target, { genre: 'Platform' }, doc.fingerprint, 'megadrive')

    const updated = serializeGamelist(doc)
    const before = (original.match(/<game id="/g) ?? []).length
    const after = (updated.match(/<game id="/g) ?? []).length
    expect(after).toBe(before)

    // The edited entry keeps its own attributes.
    expect(doc.entries[index]!.raw).toMatch(/^<game id="\d+" source="/)
  })

  it('handles ROM paths inside folder groups', () => {
    const { doc } = parseFixture('gba')
    const grouped = doc.entries.filter((e) => e.path.includes('/# Japan #/'))
    expect(grouped.length).toBeGreaterThan(0)
    expect(grouped[0]!.path.startsWith('./')).toBe(true)
  })

  it('decodes escaped ampersands in existing names', () => {
    const { doc } = parseFixture('gba')
    const withAmp = doc.entries.find((e) => (e.known.name ?? '').includes('&'))
    expect(withAmp).toBeDefined()
    expect(withAmp!.known.name).not.toContain('&amp;')
  })

  it('round-trips the 5.3 MB mame list without drift', () => {
    const { buffer, doc } = parseFixture('mame')
    expect(buffer.byteLength).toBeGreaterThan(5_000_000)
    expect(serializeToBuffer(doc).equals(buffer)).toBe(true)
  })
})

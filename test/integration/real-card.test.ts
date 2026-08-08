/**
 * Integration tests against a physically attached R36S card.
 *
 * Strictly read-only — these never write to the card. They skip automatically when no
 * card is present, so CI and other machines are unaffected.
 *
 * Point them at a different mount with R36S_CARD=/Volumes/ROMS.
 */

import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { detectCards, inspectFolder, scoreRoot } from '../../src/main/card/detect'
import { buildHealthReport, listRomFiles, loadSystem, scanSystems } from '../../src/main/card/scan'

/** Find an attached card: explicit override, else the first detected candidate. */
function findCard(): string | null {
  const override = process.env['R36S_CARD']
  if (override) return existsSync(override) ? override : null

  for (const root of ['E:\\', 'D:\\', 'F:\\', 'G:\\']) {
    if (!existsSync(root)) continue
    try {
      const names = readdirSync(root).map((n) => n.toLowerCase())
      // A ROM card has these three together; a normal drive does not.
      if (names.includes('snes') && names.includes('psx') && names.includes('gba')) return root
    } catch {
      continue
    }
  }
  return null
}

const CARD = findCard()
const describeCard = CARD ? describe : describe.skip

if (!CARD) {
  // eslint-disable-next-line no-console
  console.log('[integration] No R36S card attached — skipping. Set R36S_CARD to override.')
}

describeCard('attached card', () => {
  const root = CARD!

  it('scores the card far above the detection threshold', async () => {
    const score = await scoreRoot(root)
    expect(score).toBeGreaterThan(50)
  })

  it('detects the card among all mounted drives', async () => {
    const cards = await detectCards()
    expect(cards.map((c) => c.rootPath.toLowerCase())).toContain(root.toLowerCase())
  })

  it('does not mistake the system drive for a card', async () => {
    expect(await scoreRoot('C:\\')).toBeLessThan(5)
  })

  it('accepts the card as a manually picked folder', async () => {
    const info = await inspectFolder(root)
    expect(info).not.toBeNull()
    expect(info!.matchedSystems).toBeGreaterThan(50)
  })

  it('rejects a path that is not a directory', async () => {
    expect(await inspectFolder(join(root, 'definitely-not-here'))).toBeNull()
  })

  it('enumerates systems and excludes non-system directories', async () => {
    const systems = await scanSystems(root)
    expect(systems.length).toBeGreaterThan(50)

    const keys = systems.map((s) => s.key.toLowerCase())
    for (const key of ['snes', 'psx', 'gba', 'psp', 'mame']) {
      expect(keys, `missing ${key}`).toContain(key)
    }
    // These sit beside the systems but hold no games.
    for (const key of ['themes', 'bios', 'bezels', 'savestates']) {
      expect(keys, `should have excluded ${key}`).not.toContain(key)
    }
  })

  it('gives every populated system a sensible display name', async () => {
    const systems = await scanSystems(root)
    const snes = systems.find((s) => s.key === 'snes')
    expect(snes?.displayName).toBe('Super Nintendo')
    expect(snes?.hasGamelist).toBe(true)
    expect(snes?.gameCount).toBeGreaterThan(1000)
  })

  it.each(['snes', 'psx', 'gba', 'psp'])('opens %s and resolves its media', async (system) => {
    const loaded = await loadSystem(root, system)

    expect(loaded.doc.entries.length).toBeGreaterThan(0)
    expect(loaded.index).toHaveLength(loaded.doc.entries.length)

    // Every row must carry a usable display name.
    expect(loaded.index.every((i) => i.name.length > 0)).toBe(true)

    // The card is well scraped; most entries should resolve to real art.
    expect(loaded.withArtCount).toBeGreaterThan(0)
  })

  it('infers the per-system art directory from real data', async () => {
    // Measured on the card: three different conventions.
    expect((await loadSystem(root, 'psx')).convention.imageDir).toBe('images')
    expect((await loadSystem(root, 'gba')).convention.imageDir).toBe('downloaded_images')
    expect((await loadSystem(root, 'megadrive')).convention.imageDir).toBe('media/images')
  })

  it('finds ROM files without descending into media directories', async () => {
    const roms = await listRomFiles(join(root, 'psx'), 'psx')
    expect(roms.length).toBeGreaterThan(0)

    // No image or video should ever be classed as a ROM.
    const misclassified = roms.filter((r) => /\.(png|jpg|jpeg|mp4|xml)$/i.test(r))
    expect(misclassified).toHaveLength(0)
  })

  it('preserves the PSP fork’s non-standard tags when reading the real file', async () => {
    const loaded = await loadSystem(root, 'psp')
    const first = loaded.doc.entries[0]
    expect(first).toBeDefined()

    const tags = first!.extra.map((f) => f.tag)
    expect(tags).toEqual(expect.arrayContaining(['gameid', 'zh_CN', 'timer']))
  })

  it('builds a health report for a small system', async () => {
    const report = await buildHealthReport(root, 'cps3')

    expect(report.system).toBe('cps3')
    expect(Array.isArray(report.issues)).toBe(true)
    expect(report.reclaimableBytes).toBeGreaterThanOrEqual(0)

    // Every issue must name a real kind and a non-empty path.
    for (const issue of report.issues) {
      expect(issue.relPath.length).toBeGreaterThan(0)
      expect(['orphan-rom', 'missing-rom', 'broken-image', 'unreferenced-art']).toContain(issue.kind)
    }
  })
})

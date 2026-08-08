/**
 * Media convention inference, checked against the real card.
 *
 * The expected values here were measured directly from the SD card, so a failure
 * means the inference disagrees with what EmulationStation actually does — which
 * would send new box art to a directory the console never reads.
 */

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { decodeSource, parseGamelist } from '../../src/main/gamelist/parse'
import {
  deriveImagePath,
  inferMediaConvention,
  normalizeRelPath,
  toGamelistPath
} from '../../src/main/gamelist/media'

const FIXTURE_DIR = join(__dirname, '..', 'fixtures', 'gamelists')

function entriesFor(system: string) {
  const buffer = readFileSync(join(FIXTURE_DIR, `${system}.xml`))
  const { text, hasBom } = decodeSource(buffer)
  return parseGamelist(text, hasBom, system, `${system}/gamelist.xml`).entries
}

describe('inferMediaConvention', () => {
  // Measured on the card: three different conventions across four systems.
  it.each([
    ['psx', 'images'],
    ['gba', 'downloaded_images'],
    ['snes', 'downloaded_images'],
    ['megadrive', 'media/images']
  ])('infers %s art directory as %s', (system, expected) => {
    expect(inferMediaConvention(entriesFor(system)).imageDir).toBe(expected)
  })

  it('reports high confidence when a system is consistent', () => {
    const convention = inferMediaConvention(entriesFor('psx'))
    expect(convention.confidence).toBeGreaterThan(0.9)
    expect(convention.isFallback).toBe(false)
  })

  it('falls back when nothing has art', () => {
    const convention = inferMediaConvention([])
    expect(convention).toEqual({ imageDir: 'images', confidence: 0, isFallback: true })
  })
})

describe('deriveImagePath', () => {
  it('places art beside the system convention for a root-level ROM', () => {
    expect(deriveImagePath('./Super Mario World.zip', 'downloaded_images', '.png')).toBe(
      './downloaded_images/Super Mario World.png'
    )
  })

  it('mirrors the ROM folder group, as the card already does', () => {
    // gba stores './# Japan #/Acrobat Kid (Japan).zip' art under the same group.
    expect(deriveImagePath('./# Japan #/Acrobat Kid (Japan).zip', 'downloaded_images', '.png')).toBe(
      './downloaded_images/# Japan #/Acrobat Kid (Japan).png'
    )
  })

  it('handles nested media conventions', () => {
    expect(deriveImagePath('./Sonic.md', 'media/images', '.jpg')).toBe('./media/images/Sonic.jpg')
  })

  it('accepts an extension with or without a leading dot, and lowercases it', () => {
    expect(deriveImagePath('./Game.zip', 'images', 'PNG')).toBe('./images/Game.png')
    expect(deriveImagePath('./Game.zip', 'images', '.PNG')).toBe('./images/Game.png')
  })

  it('replaces only the final extension', () => {
    expect(deriveImagePath('./Game v1.2.zip', 'images', '.png')).toBe('./images/Game v1.2.png')
  })

  it('matches the real art path of a scraped gba entry', () => {
    const entries = entriesFor('gba')
    const grouped = entries.find((e) => e.path.includes('# Japan #') && e.known.image)
    expect(grouped).toBeDefined()

    const derived = deriveImagePath(grouped!.path, 'downloaded_images', '.png')
    expect(normalizeRelPath(derived)).toBe(normalizeRelPath(grouped!.known.image!))
  })
})

describe('path normalisation', () => {
  it('strips the ./ prefix and normalises separators', () => {
    expect(normalizeRelPath('./images/foo.png')).toBe('images/foo.png')
    expect(normalizeRelPath('images\\foo.png')).toBe('images/foo.png')
    expect(normalizeRelPath('/images/foo.png')).toBe('images/foo.png')
  })

  it('round-trips through the gamelist form', () => {
    expect(toGamelistPath(normalizeRelPath('./a/b.png'))).toBe('./a/b.png')
  })
})

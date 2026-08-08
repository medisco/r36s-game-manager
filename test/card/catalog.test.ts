/**
 * ROM identification.
 *
 * The consequence of getting this wrong is visible in the UI: a false negative hides
 * a real game, and a false positive lists box art as an uncatalogued ROM in the
 * health report.
 */

import { describe, expect, it } from 'vitest'
import { NON_ROM_SUBDIRS, displayNameFor, getSystem, isKnownSystem, looksLikeRom } from '../../src/main/card/catalog'

describe('system lookup', () => {
  it('recognises systems present on the card', () => {
    for (const key of ['snes', 'psx', 'psp', 'gba', 'mame', 'megadrive', 'atarilynx']) {
      expect(isKnownSystem(key), key).toBe(true)
    }
  })

  it('is case-insensitive', () => {
    expect(isKnownSystem('SNES')).toBe(true)
    expect(getSystem('PSX')?.key).toBe('psx')
  })

  it('rejects unknown directories', () => {
    expect(isKnownSystem('themes')).toBe(false)
    expect(isKnownSystem('not-a-console')).toBe(false)
  })

  it('falls back to the raw key for unknown systems', () => {
    expect(displayNameFor('snes')).toBe('Super Nintendo')
    expect(displayNameFor('mystery')).toBe('mystery')
  })
})

describe('looksLikeRom', () => {
  it('accepts real ROM extensions per system', () => {
    expect(looksLikeRom('snes', 'Super Metroid (USA).zip')).toBe(true)
    expect(looksLikeRom('snes', 'Super Metroid (USA).sfc')).toBe(true)
    expect(looksLikeRom('psx', '000001.chd')).toBe(true)
    expect(looksLikeRom('psp', 'Tekken 5.cso')).toBe(true)
    expect(looksLikeRom('gba', 'Fire Emblem.gba')).toBe(true)
    expect(looksLikeRom('n64', 'Mario 64.z64')).toBe(true)
  })

  it('rejects box art and video, which share these directories', () => {
    expect(looksLikeRom('snes', 'Super Metroid (USA).png')).toBe(false)
    expect(looksLikeRom('psx', '000001.jpg')).toBe(false)
    expect(looksLikeRom('gba', 'preview.mp4')).toBe(false)
  })

  it('rejects gamelist.xml itself', () => {
    expect(looksLikeRom('snes', 'gamelist.xml')).toBe(false)
  })

  it('rejects emulator state files', () => {
    expect(looksLikeRom('snes', 'Super Metroid (USA).srm')).toBe(false)
    expect(looksLikeRom('gba', 'Fire Emblem.sav')).toBe(false)
  })

  it('rejects extensions the system does not use', () => {
    // A .gba file sitting in the snes folder is not a SNES ROM.
    expect(looksLikeRom('snes', 'Fire Emblem.gba')).toBe(false)
  })

  it('lets a system claim an extension the global blocklist rejects', () => {
    // `dat` is junk almost everywhere but is a real ROM for naomi/atomiswave.
    expect(looksLikeRom('naomi', 'game.dat')).toBe(true)
    expect(looksLikeRom('snes', 'game.dat')).toBe(false)
  })

  it('is permissive for unknown systems but still excludes obvious non-ROMs', () => {
    expect(looksLikeRom('homebrew-thing', 'game.xyz')).toBe(true)
    expect(looksLikeRom('homebrew-thing', 'art.png')).toBe(false)
  })

  it('rejects files with no extension', () => {
    expect(looksLikeRom('snes', 'README')).toBe(false)
    expect(looksLikeRom('snes', '.hidden')).toBe(false)
  })
})

describe('non-ROM subdirectories', () => {
  it('covers every media directory seen on the card', () => {
    // Measured: psx uses images/, gba+snes use downloaded_images/, megadrive uses media/.
    for (const dir of ['images', 'downloaded_images', 'downloaded_videos', 'media', 'boxart', 'wheel', 'snap']) {
      expect(NON_ROM_SUBDIRS.has(dir), dir).toBe(true)
    }
  })

  it('excludes the app’s own backup directory from ROM scans', () => {
    expect(NON_ROM_SUBDIRS.has('.gamemanager-backups')).toBe(true)
  })
})

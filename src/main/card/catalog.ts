/**
 * Catalog of EmulationStation system directories.
 *
 * Two jobs:
 *   1. Card detection — a directory holding many of these names is a ROM card.
 *   2. ROM identification — telling a game file apart from box art, save states,
 *      and the assorted junk that accumulates in a system folder.
 *
 * The list was taken from a real R36S/ArkOS card and covers the systems that ship
 * with it. An unrecognised directory is still shown and still editable; it just does
 * not contribute to the detection score and falls back to a permissive extension set.
 */

export interface SystemDefinition {
  /** Directory name on the card, and the ES system key. */
  key: string
  displayName: string
  /** Lowercase ROM extensions, without the dot. */
  extensions: string[]
}

/** Archive formats usable by nearly every core. */
const ARCHIVES = ['zip', '7z']

/** Disc image formats shared across CD-based systems. */
const DISC = ['chd', 'cue', 'bin', 'iso', 'img', 'ccd', 'sub', 'mdf', 'pbp', 'm3u', 'toc']

export const SYSTEMS: readonly SystemDefinition[] = [
  { key: '3do', displayName: '3DO Interactive Multiplayer', extensions: [...DISC] },
  { key: 'alg', displayName: 'American Laser Games', extensions: [...DISC] },
  { key: 'amiga', displayName: 'Commodore Amiga', extensions: ['adf', 'ipf', 'dms', 'lha', 'uae', 'hdf', ...ARCHIVES] },
  { key: 'amigacd32', displayName: 'Commodore Amiga CD32', extensions: [...DISC] },
  { key: 'amstradcpc', displayName: 'Amstrad CPC', extensions: ['dsk', 'sna', 'tap', 'cdt', 'voc', ...ARCHIVES] },
  { key: 'arcade', displayName: 'Arcade', extensions: [...ARCHIVES] },
  { key: 'astrocde', displayName: 'Bally Astrocade', extensions: ['bin', ...ARCHIVES] },
  { key: 'atari800', displayName: 'Atari 800', extensions: ['atr', 'xex', 'cas', 'car', 'bin', ...ARCHIVES] },
  { key: 'atari2600', displayName: 'Atari 2600', extensions: ['a26', 'bin', ...ARCHIVES] },
  { key: 'atari5200', displayName: 'Atari 5200', extensions: ['a52', 'bin', ...ARCHIVES] },
  { key: 'atari7800', displayName: 'Atari 7800', extensions: ['a78', 'bin', ...ARCHIVES] },
  { key: 'atarijaguar', displayName: 'Atari Jaguar', extensions: ['j64', 'jag', 'rom', 'abs', 'cof', ...ARCHIVES] },
  { key: 'atarilynx', displayName: 'Atari Lynx', extensions: ['lnx', 'o', ...ARCHIVES] },
  { key: 'atarist', displayName: 'Atari ST', extensions: ['st', 'msa', 'stx', 'dim', 'ipf', ...ARCHIVES] },
  { key: 'atarixegs', displayName: 'Atari XE Game System', extensions: ['atr', 'xex', 'bin', ...ARCHIVES] },
  { key: 'atomiswave', displayName: 'Atomiswave', extensions: ['lst', 'bin', 'dat', ...ARCHIVES] },
  { key: 'c16', displayName: 'Commodore 16', extensions: ['d64', 'prg', 'tap', ...ARCHIVES] },
  { key: 'c64', displayName: 'Commodore 64', extensions: ['d64', 'g64', 't64', 'prg', 'crt', 'tap', 'nib', ...ARCHIVES] },
  { key: 'c128', displayName: 'Commodore 128', extensions: ['d64', 'g64', 'prg', 'crt', ...ARCHIVES] },
  { key: 'channelf', displayName: 'Fairchild Channel F', extensions: ['bin', 'rom', 'chf', ...ARCHIVES] },
  { key: 'coleco', displayName: 'ColecoVision', extensions: ['col', 'bin', 'rom', ...ARCHIVES] },
  { key: 'cps1', displayName: 'Capcom Play System', extensions: [...ARCHIVES] },
  { key: 'cps2', displayName: 'Capcom Play System II', extensions: [...ARCHIVES] },
  { key: 'cps3', displayName: 'Capcom Play System III', extensions: [...ARCHIVES] },
  { key: 'daphne', displayName: 'Daphne Laserdisc', extensions: ['daphne', 'squashfs', 'txt'] },
  { key: 'doom', displayName: 'Doom', extensions: ['wad', 'iwad', 'pwad', ...ARCHIVES] },
  { key: 'dos', displayName: 'MS-DOS', extensions: ['dosz', 'conf', 'bat', 'exe', 'com', ...ARCHIVES] },
  { key: 'dreamcast', displayName: 'Sega Dreamcast', extensions: ['gdi', 'cdi', ...DISC] },
  { key: 'easyrpg', displayName: 'EasyRPG', extensions: ['easyrpg', 'ldb', ...ARCHIVES] },
  { key: 'famicom', displayName: 'Nintendo Famicom', extensions: ['nes', 'unf', 'unif', 'fds', ...ARCHIVES] },
  { key: 'fds', displayName: 'Famicom Disk System', extensions: ['fds', ...ARCHIVES] },
  { key: 'gameandwatch', displayName: 'Game & Watch', extensions: ['mgw', 'bin', ...ARCHIVES] },
  { key: 'gamegear', displayName: 'Sega Game Gear', extensions: ['gg', 'bin', 'sms', ...ARCHIVES] },
  { key: 'gb', displayName: 'Nintendo Game Boy', extensions: ['gb', 'gbc', 'dmg', ...ARCHIVES] },
  { key: 'gba', displayName: 'Nintendo Game Boy Advance', extensions: ['gba', 'agb', 'bin', ...ARCHIVES] },
  { key: 'gbc', displayName: 'Nintendo Game Boy Color', extensions: ['gbc', 'gb', 'cgb', ...ARCHIVES] },
  { key: 'genesis', displayName: 'Sega Genesis', extensions: ['md', 'gen', 'smd', 'bin', ...ARCHIVES] },
  { key: 'intellivision', displayName: 'Mattel Intellivision', extensions: ['int', 'bin', 'rom', ...ARCHIVES] },
  { key: 'lowresnx', displayName: 'LowRes NX', extensions: ['nx'] },
  { key: 'mame', displayName: 'MAME', extensions: [...ARCHIVES] },
  { key: 'mastersystem', displayName: 'Sega Master System', extensions: ['sms', 'bin', ...ARCHIVES] },
  { key: 'megadrive', displayName: 'Sega Mega Drive', extensions: ['md', 'gen', 'smd', 'bin', ...ARCHIVES] },
  { key: 'megaduck', displayName: 'Mega Duck', extensions: ['bin', ...ARCHIVES] },
  { key: 'msumd', displayName: 'Mega Drive MSU', extensions: ['md', 'gen', 'cue', ...ARCHIVES] },
  { key: 'msx', displayName: 'MSX', extensions: ['rom', 'mx1', 'dsk', 'cas', ...ARCHIVES] },
  { key: 'msx2', displayName: 'MSX2', extensions: ['rom', 'mx2', 'dsk', 'cas', ...ARCHIVES] },
  { key: 'n64', displayName: 'Nintendo 64', extensions: ['n64', 'z64', 'v64', 'rom', ...ARCHIVES] },
  { key: 'n64dd', displayName: 'Nintendo 64DD', extensions: ['ndd', 'n64', 'z64', ...ARCHIVES] },
  { key: 'naomi', displayName: 'Sega NAOMI', extensions: ['lst', 'bin', 'dat', ...ARCHIVES] },
  { key: 'nds', displayName: 'Nintendo DS', extensions: ['nds', 'dsi', 'ids', ...ARCHIVES] },
  { key: 'neogeo', displayName: 'SNK Neo Geo', extensions: [...ARCHIVES] },
  { key: 'neogeocd', displayName: 'SNK Neo Geo CD', extensions: [...DISC] },
  { key: 'nes', displayName: 'Nintendo Entertainment System', extensions: ['nes', 'unf', 'unif', ...ARCHIVES] },
  { key: 'ngp', displayName: 'SNK Neo Geo Pocket', extensions: ['ngp', 'ngc', ...ARCHIVES] },
  { key: 'ngpc', displayName: 'SNK Neo Geo Pocket Color', extensions: ['ngc', 'ngp', ...ARCHIVES] },
  { key: 'odyssey2', displayName: 'Magnavox Odyssey 2', extensions: ['bin', 'rom', ...ARCHIVES] },
  { key: 'openbor', displayName: 'OpenBOR', extensions: ['pak'] },
  { key: 'pc98', displayName: 'NEC PC-98', extensions: ['d98', 'fdi', 'hdi', 'hdm', 'nhd', ...DISC, ...ARCHIVES] },
  { key: 'pcengine', displayName: 'NEC PC Engine', extensions: ['pce', 'sgx', 'bin', ...ARCHIVES] },
  { key: 'pcenginecd', displayName: 'NEC PC Engine CD', extensions: [...DISC] },
  { key: 'pcfx', displayName: 'NEC PC-FX', extensions: [...DISC] },
  { key: 'pokemonmini', displayName: 'Pokémon Mini', extensions: ['min', ...ARCHIVES] },
  { key: 'ports', displayName: 'Ports', extensions: ['sh', 'port'] },
  { key: 'ports_scripts', displayName: 'Port Scripts', extensions: ['sh'] },
  { key: 'psp', displayName: 'Sony PlayStation Portable', extensions: ['iso', 'cso', 'chd', 'pbp', 'elf'] },
  { key: 'pspminis', displayName: 'PSP Minis', extensions: ['iso', 'cso', 'pbp'] },
  { key: 'psx', displayName: 'Sony PlayStation', extensions: [...DISC, 'ecm', 'exe'] },
  { key: 'satellaview', displayName: 'Satellaview', extensions: ['sfc', 'smc', 'bs', ...ARCHIVES] },
  { key: 'saturn', displayName: 'Sega Saturn', extensions: [...DISC] },
  { key: 'scummvm', displayName: 'ScummVM', extensions: ['scummvm', 'svm', ...ARCHIVES] },
  { key: 'sega32x', displayName: 'Sega 32X', extensions: ['32x', 'md', 'bin', 'smd', ...ARCHIVES] },
  { key: 'segacd', displayName: 'Sega CD', extensions: [...DISC] },
  { key: 'sfc', displayName: 'Super Famicom', extensions: ['sfc', 'smc', 'fig', 'swc', ...ARCHIVES] },
  { key: 'sg-1000', displayName: 'Sega SG-1000', extensions: ['sg', 'bin', ...ARCHIVES] },
  { key: 'sgb', displayName: 'Super Game Boy', extensions: ['gb', 'gbc', 'sgb', ...ARCHIVES] },
  { key: 'snes', displayName: 'Super Nintendo', extensions: ['sfc', 'smc', 'fig', 'swc', ...ARCHIVES] },
  { key: 'snes-hacks', displayName: 'Super Nintendo (Hacks)', extensions: ['sfc', 'smc', ...ARCHIVES] },
  { key: 'snesmsu1', displayName: 'Super Nintendo MSU-1', extensions: ['sfc', 'smc', 'cue', ...ARCHIVES] },
  { key: 'solarus', displayName: 'Solarus', extensions: ['solarus'] },
  { key: 'sufami', displayName: 'Sufami Turbo', extensions: ['st', 'sfc', ...ARCHIVES] },
  { key: 'supergrafx', displayName: 'NEC SuperGrafx', extensions: ['sgx', 'pce', ...ARCHIVES] },
  { key: 'supervision', displayName: 'Watara Supervision', extensions: ['sv', 'bin', ...ARCHIVES] },
  { key: 'ti99', displayName: 'Texas Instruments TI-99', extensions: ['rpk', 'bin', ...ARCHIVES] },
  { key: 'tic80', displayName: 'TIC-80', extensions: ['tic'] },
  { key: 'turbografx', displayName: 'NEC TurboGrafx-16', extensions: ['pce', 'sgx', 'bin', ...ARCHIVES] },
  { key: 'turbografxcd', displayName: 'NEC TurboGrafx-CD', extensions: [...DISC] },
  { key: 'uzebox', displayName: 'Uzebox', extensions: ['uze'] },
  { key: 'vectrex', displayName: 'GCE Vectrex', extensions: ['vec', 'bin', 'gam', ...ARCHIVES] },
  { key: 'virtualboy', displayName: 'Nintendo Virtual Boy', extensions: ['vb', 'vboy', 'bin', ...ARCHIVES] },
  { key: 'vmu', displayName: 'Dreamcast VMU', extensions: ['vms', 'bin', ...ARCHIVES] },
  { key: 'wolf', displayName: 'Wolfenstein 3D', extensions: ['wl6', 'exe', 'pk3', ...ARCHIVES] },
  { key: 'wonderswan', displayName: 'Bandai WonderSwan', extensions: ['ws', 'wsc', ...ARCHIVES] },
  { key: 'wonderswancolor', displayName: 'Bandai WonderSwan Color', extensions: ['wsc', 'ws', ...ARCHIVES] },
  { key: 'x1', displayName: 'Sharp X1', extensions: ['dx1', 'd88', '2d', 'tap', ...ARCHIVES] },
  { key: 'x68000', displayName: 'Sharp X68000', extensions: ['dim', 'xdf', 'd88', 'hdm', ...ARCHIVES] },
  { key: 'zx81', displayName: 'Sinclair ZX81', extensions: ['p', 'tzx', 't81', ...ARCHIVES] },
  { key: 'zxspectrum', displayName: 'Sinclair ZX Spectrum', extensions: ['tzx', 'tap', 'z80', 'sna', 'trd', ...ARCHIVES] }
]

const BY_KEY = new Map(SYSTEMS.map((s) => [s.key, s]))

/**
 * Directories that live alongside systems but hold no games.
 *
 * Skipping these keeps them out of the sidebar and stops them inflating the
 * detection score of a folder that merely happens to contain a `bios` directory.
 */
export const NON_SYSTEM_DIRS: ReadonlySet<string> = new Set([
  'system volume information',
  '$recycle.bin',
  'found.000',
  '.update',
  '.trash-1000',
  'backup',
  'bezels',
  'bgm',
  'bgmusic',
  'bios',
  'cheats',
  'launchimages',
  'overlays',
  'savestates',
  'saves',
  'screenshots',
  'shaders',
  'themes',
  'tools',
  'videos'
])

/** Subdirectories inside a system folder that hold media or emulator state, not ROMs. */
export const NON_ROM_SUBDIRS: ReadonlySet<string> = new Set([
  'downloaded_images',
  'downloaded_videos',
  'images',
  'image',
  'media',
  'videos',
  'video',
  'boxart',
  'cartart',
  'wheel',
  'marquees',
  'snap',
  'artwork',
  'manuals',
  'logs_arrm',
  'savestates',
  'saves',
  'cheats',
  'backup',
  'hi',
  'inp',
  'nvram',
  'memcard',
  'samples',
  'diff',
  'clrmamepro',
  '.gamemanager-backups'
])

/** Extensions that are never ROMs, whatever folder they sit in. */
export const NON_ROM_EXTENSIONS: ReadonlySet<string> = new Set([
  'png',
  'jpg',
  'jpeg',
  'gif',
  'bmp',
  'webp',
  'mp4',
  'mkv',
  'avi',
  'webm',
  'mpg',
  'xml',
  'txt',
  'srm',
  'sav',
  'state',
  'db',
  'dat',
  'cfg',
  'ini',
  'log',
  'bak',
  'tmp'
])

export function getSystem(key: string): SystemDefinition | undefined {
  return BY_KEY.get(key.toLowerCase())
}

export function isKnownSystem(key: string): boolean {
  return BY_KEY.has(key.toLowerCase())
}

export function displayNameFor(key: string): string {
  return BY_KEY.get(key.toLowerCase())?.displayName ?? key
}

/**
 * Decide whether a filename looks like a ROM for the given system.
 *
 * Known systems use their extension list. Unknown systems fall back to "anything that
 * is not obviously media or emulator state", which errs toward showing the user a file
 * rather than hiding it.
 */
export function looksLikeRom(system: string, filename: string): boolean {
  const dot = filename.lastIndexOf('.')
  if (dot <= 0) return false
  const ext = filename.slice(dot + 1).toLowerCase()

  // A system's own extension list wins over the global blocklist: `dat` is junk
  // almost everywhere but is a real ROM for naomi and atomiswave.
  const def = getSystem(system)
  if (def) return def.extensions.includes(ext)

  return !NON_ROM_EXTENSIONS.has(ext)
}

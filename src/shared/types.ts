/**
 * Types shared across the main process, preload bridge, and renderer.
 *
 * Nothing here may import Node or DOM APIs — it is compiled into both bundles.
 */

/**
 * Tags we understand well enough to surface as typed fields.
 *
 * Everything NOT in this list is preserved verbatim in `GameEntry.extra` and shown
 * read-only in the UI. That is what keeps the Chinese PSP fork's `zh_CN`/`gameid`/
 * `timer` tags — and anything else a scraper invented — from being destroyed on save.
 */
export const KNOWN_TAGS = [
  // Identity and presentation
  'name',
  'sortname',
  'desc',
  'genre',
  'developer',
  'publisher',
  'players',
  'rating',
  'releasedate',
  'region',
  'lang',
  'favorite',
  // Media references
  'image',
  'thumbnail',
  'marquee',
  'video',
  // Play statistics
  'playcount',
  'lastplayed',
  'gametime',
  // Content hashes
  'md5',
  'hash',
  'crc32'
] as const

export type KnownTag = (typeof KNOWN_TAGS)[number]

/** Tags the metadata editor lets you change. The rest are displayed but not writable. */
export const EDITABLE_TAGS = [
  'name',
  'sortname',
  'desc',
  'genre',
  'developer',
  'publisher',
  'players',
  'rating',
  'releasedate',
  'region',
  'lang',
  'favorite'
] as const satisfies readonly KnownTag[]

export type EditableTag = (typeof EDITABLE_TAGS)[number]

/** Tags that point at a media file relative to the system directory. */
export const MEDIA_TAGS = ['image', 'thumbnail', 'marquee', 'video'] as const satisfies readonly KnownTag[]

export type MediaTag = (typeof MEDIA_TAGS)[number]

/**
 * An element we do not model — kept exactly as written so it survives a save.
 * `attrs` matters for things like `<scrap name="HfsDB" date="20250117T032837" />`.
 */
export interface RawField {
  tag: string
  value: string
  attrs?: Record<string, string>
  selfClosing?: boolean
}

export type KnownFields = Partial<Record<KnownTag, string>>

/** A single `<game>` or `<folder>` element from a gamelist.xml. */
export interface GameEntry {
  /** Stable key, `${system}:${path}`. Unique within a card. */
  id: string
  kind: 'game' | 'folder'
  /** Verbatim `<path>` value, e.g. `./# Japan #/Acrobat Kid (Japan).zip`. */
  path: string
  known: KnownFields
  /** Every unmodelled child element, in source order. */
  extra: RawField[]
  /** Original child tag sequence, so a rewrite can preserve ordering. */
  childOrder: string[]
}

/** Lightweight row shipped to the renderer for virtualized lists. */
export interface GameIndexItem {
  id: string
  kind: 'game' | 'folder'
  name: string
  path: string
  /** Directory portion of `path`, '' when the ROM sits at the system root. */
  group: string
  hasImage: boolean
  /** True when `<path>` resolves to a file that actually exists on the card. */
  romExists: boolean
}

export interface SystemInfo {
  /** Directory name on the card, e.g. `snes`. Also the ES system key. */
  key: string
  /** Human label from the catalog, falling back to `key`. */
  displayName: string
  absPath: string
  hasGamelist: boolean
  gameCount: number
  /**
   * Entries whose `<image>` resolves to a file that exists.
   * Undefined until the system is opened — verifying art means stat-ing every
   * referenced file, which is far too slow to do for all ~110 systems up front.
   */
  withArtCount?: number
}

export interface CardInfo {
  rootPath: string
  label?: string
  /** How many child directories matched the known-system catalog. */
  matchedSystems: number
  /** Only present for detected drives, not manually picked folders. */
  totalBytes?: number
  freeBytes?: number
}

/** Where a system keeps its box art, inferred from existing `<image>` values. */
export interface MediaConvention {
  /** Directory relative to the system root, e.g. `downloaded_images`. */
  imageDir: string
  /** How confident the inference is: share of entries agreeing, 0..1. */
  confidence: number
  /** True when no entry had an image and we fell back to a default. */
  isFallback: boolean
}

export type HealthIssueKind =
  | 'orphan-rom' // file on disk, no gamelist entry
  | 'missing-rom' // gamelist entry, no file on disk
  | 'broken-image' // <image> points at a file that does not exist
  | 'unreferenced-art' // art file no entry references

export interface HealthIssue {
  kind: HealthIssueKind
  system: string
  /** Path relative to the system directory. */
  relPath: string
  /** Set for entry-derived issues. */
  entryId?: string
  /** Set for file-derived issues (orphan ROMs, unreferenced art). */
  bytes?: number
}

export interface HealthReport {
  system: string
  issues: HealthIssue[]
  reclaimableBytes: number
}

/** Progress event emitted during long file copies or deletes. */
export interface TransferProgress {
  operationId: string
  completed: number
  total: number
  currentFile: string
  bytesCopied: number
  totalBytes: number
}

export interface SaveResult {
  system: string
  backupPath: string | null
  bytesWritten: number
}

/** What a delete would remove, shown for confirmation before anything happens. */
export interface DeletePlan {
  entryId: string
  romPath: string | null
  mediaPaths: string[]
  totalBytes: number
}

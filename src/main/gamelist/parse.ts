/**
 * gamelist.xml -> in-memory document.
 *
 * The document keeps the original source split into gaps and entry slices. An entry
 * that nobody edits is written back out as the exact bytes it came in as, which is
 * what makes byte-identical round-tripping true by construction rather than by
 * carefully re-implementing every writer's formatting quirks.
 */

import { KNOWN_TAGS, type GameEntry, type KnownFields, type KnownTag, type RawField } from '@shared/types'
import { decodeEntities, scanElements, type ElementSpan } from './xml-scan'
import { detectFingerprint, type Fingerprint } from './fingerprint'

const KNOWN_TAG_SET: ReadonlySet<string> = new Set<string>(KNOWN_TAGS)
const ENTRY_TAGS: ReadonlySet<string> = new Set(['game', 'folder'])

/** A child element of an entry, with offsets relative to the entry's raw slice. */
export interface EntryChild {
  tag: string
  attrs: Record<string, string>
  attrOrder: string[]
  selfClosing: boolean
  start: number
  end: number
  contentStart: number
  contentEnd: number
}

export interface DocEntry {
  id: string
  kind: 'game' | 'folder'
  /** Exact source slice, from `<game` through `</game>`. */
  raw: string
  children: EntryChild[]
  path: string
  known: KnownFields
  extra: RawField[]
  childOrder: string[]
}

export interface GamelistDocument {
  system: string
  filePath: string
  hasBom: boolean
  /**
   * Text surrounding the entries. Length is always `entries.length + 1`:
   * `gaps[0]` precedes the first entry, `gaps[n]` follows the last.
   */
  gaps: string[]
  entries: DocEntry[]
  fingerprint: Fingerprint
  /** True when no `<gameList>` root was found; the file is passed through untouched. */
  isOpaque: boolean
}

const UTF8_BOM = '﻿'

/** Convert file bytes to text, reporting whether a BOM was present. */
export function decodeSource(buffer: Buffer): { text: string; hasBom: boolean } {
  const text = buffer.toString('utf8')
  if (text.startsWith(UTF8_BOM)) return { text: text.slice(1), hasBom: true }
  return { text, hasBom: false }
}

function toEntryChild(span: ElementSpan, offset: number): EntryChild {
  return {
    tag: span.tag,
    attrs: span.attrs,
    attrOrder: span.attrOrder,
    selfClosing: span.selfClosing,
    start: span.start - offset,
    end: span.end - offset,
    contentStart: span.selfClosing ? -1 : span.contentStart - offset,
    contentEnd: span.selfClosing ? -1 : span.contentEnd - offset
  }
}

function childText(src: string, child: EntryChild): string {
  if (child.selfClosing) return ''
  return decodeEntities(src.slice(child.contentStart, child.contentEnd))
}

/**
 * Parse a gamelist.
 *
 * `system` is the directory name (e.g. `snes`) and is used to build stable entry ids.
 */
export function parseGamelist(text: string, hasBom: boolean, system: string, filePath: string): GamelistDocument {
  const root = findRoot(text)

  if (!root) {
    // No <gameList> — keep the file intact rather than guessing at its structure.
    return {
      system,
      filePath,
      hasBom,
      gaps: [text],
      entries: [],
      fingerprint: detectFingerprint(text, -1, -1, hasBom),
      isOpaque: true
    }
  }

  const spans = scanElements(text, root.contentStart, root.contentEnd, ENTRY_TAGS)

  const first = spans[0]
  const fingerprint = detectFingerprint(text, first ? first.start : -1, first ? first.end : -1, hasBom)

  const gaps: string[] = []
  const entries: DocEntry[] = []
  let cursor = 0

  for (const span of spans) {
    gaps.push(text.slice(cursor, span.start))
    const raw = text.slice(span.start, span.end)
    entries.push(rebuildEntry(raw, span.tag === 'folder' ? 'folder' : 'game', system))
    cursor = span.end
  }
  gaps.push(text.slice(cursor))

  return { system, filePath, hasBom, gaps, entries, fingerprint, isOpaque: false }
}

/** Find the `<gameList>` root, tolerating a differently-cased or absent tag. */
function findRoot(text: string): ElementSpan | null {
  const candidates = scanElements(text, 0, text.length)
  for (const span of candidates) {
    if (span.tag.toLowerCase() === 'gamelist' && !span.selfClosing) return span
  }
  return null
}

/**
 * Build a `DocEntry` from the exact source slice of one `<game>`/`<folder>` element.
 *
 * Also used after an edit rewrites the slice, so the derived fields and child offsets
 * always describe the current `raw` rather than a stale copy.
 */
export function rebuildEntry(raw: string, kind: 'game' | 'folder', system: string): DocEntry {
  const childSpans = scanElements(raw, raw.indexOf('>') + 1, raw.length)
  const children = childSpans.map((c) => toEntryChild(c, 0))

  const known: KnownFields = {}
  const extra: RawField[] = []
  const childOrder: string[] = []
  let path = ''

  for (const child of children) {
    childOrder.push(child.tag)
    const value = childText(raw, child)

    if (child.tag === 'path') {
      path = value
      continue
    }
    if (KNOWN_TAG_SET.has(child.tag) && Object.keys(child.attrs).length === 0) {
      // First occurrence wins; duplicates are preserved as extras so nothing is lost.
      const tag = child.tag as KnownTag
      if (known[tag] === undefined) {
        known[tag] = value
        continue
      }
    }
    extra.push({
      tag: child.tag,
      value,
      ...(Object.keys(child.attrs).length > 0 ? { attrs: child.attrs } : {}),
      ...(child.selfClosing ? { selfClosing: true } : {})
    })
  }

  return {
    id: `${system}:${path}`,
    kind,
    raw,
    children,
    path,
    known,
    extra,
    childOrder
  }
}

/** Strip internal offset bookkeeping before sending an entry to the renderer. */
export function toPublicEntry(entry: DocEntry): GameEntry {
  return {
    id: entry.id,
    kind: entry.kind,
    path: entry.path,
    known: entry.known,
    extra: entry.extra,
    childOrder: entry.childOrder
  }
}

/**
 * In-memory document -> gamelist.xml bytes.
 *
 * Two guarantees this module exists to provide:
 *
 *   1. A document parsed and serialized with no edits produces the original bytes,
 *      exactly. Entries are copied as raw source, so there is nothing to get wrong.
 *   2. Editing one field rewrites only that field's span. The diff of a save is the
 *      lines you actually changed — not a reformatting of the whole file.
 *
 * The second point is what protects oddities like the PSP fork's `zh_CN` titles and
 * `<scrap name="HfsDB" date="..."/>`: they are never re-rendered, so they cannot be
 * mangled.
 */

import { encodeText } from './xml-scan'
import { renderEmptyElement, type Fingerprint } from './fingerprint'
import { rebuildEntry, type DocEntry, type EntryChild, type GamelistDocument } from './parse'

const UTF8_BOM = '﻿'

/** Reassemble the document's text. */
export function serializeGamelist(doc: GamelistDocument): string {
  const { gaps, entries } = doc

  let out = gaps[0] ?? ''
  for (let i = 0; i < entries.length; i++) {
    out += entries[i]!.raw
    out += gaps[i + 1] ?? ''
  }
  return doc.hasBom ? UTF8_BOM + out : out
}

/** Reassemble the document as bytes ready to write to disk. */
export function serializeToBuffer(doc: GamelistDocument): Buffer {
  return Buffer.from(serializeGamelist(doc), 'utf8')
}

interface Replacement {
  start: number
  end: number
  text: string
}

/** Find the first child element with the given tag and no attributes. */
function findPlainChild(children: EntryChild[], tag: string): EntryChild | undefined {
  return children.find((c) => c.tag === tag && Object.keys(c.attrs).length === 0)
}

/**
 * Index of the start of the line that the entry's closing tag sits on.
 * New child elements are inserted here so they land above `</game>` at the right depth.
 */
function closingTagLineStart(raw: string, kind: 'game' | 'folder'): number {
  const closeAt = raw.lastIndexOf(`</${kind}`)
  if (closeAt === -1) return raw.length

  let i = closeAt
  while (i > 0) {
    const ch = raw[i - 1]
    if (ch === ' ' || ch === '\t') i--
    else break
  }
  return i
}

/**
 * Apply field edits to an entry, returning a new entry.
 *
 * `edits` maps a tag name to its new plain-text value. An empty string clears the
 * field (rendered in the file's own empty-element style). Tags absent from `edits`
 * are left byte-for-byte alone.
 */
export function editEntry(
  entry: DocEntry,
  edits: Readonly<Record<string, string>>,
  fp: Fingerprint,
  system: string
): DocEntry {
  const replacements: Replacement[] = []
  const insertions: string[] = []

  for (const [tag, rawValue] of Object.entries(edits)) {
    const value = rawValue ?? ''
    const child = findPlainChild(entry.children, tag)

    if (!child) {
      if (value !== '') {
        insertions.push(`${fp.childIndent}<${tag}>${encodeText(value)}</${tag}>${fp.eol}`)
      }
      continue
    }

    if (value === '') {
      // Clearing: collapse to the file's empty-element form.
      replacements.push({ start: child.start, end: child.end, text: renderEmptyElement(tag, fp) })
      continue
    }

    if (child.selfClosing) {
      // Was `<genre />`, now has content — must become a paired element.
      replacements.push({
        start: child.start,
        end: child.end,
        text: `<${tag}>${encodeText(value)}</${tag}>`
      })
      continue
    }

    // The common case: swap only the text between the tags.
    replacements.push({ start: child.contentStart, end: child.contentEnd, text: encodeText(value) })
  }

  let raw = entry.raw

  // Descending order keeps earlier offsets valid as we splice.
  replacements.sort((a, b) => b.start - a.start)
  for (const r of replacements) {
    raw = raw.slice(0, r.start) + r.text + raw.slice(r.end)
  }

  if (insertions.length > 0) {
    const at = closingTagLineStart(raw, entry.kind)
    raw = raw.slice(0, at) + insertions.join('') + raw.slice(at)
  }

  return rebuildEntry(raw, entry.kind, system)
}

/**
 * Build a brand-new entry in the file's own style.
 *
 * `fields` is emitted in the given order, with `path` forced first to match how every
 * writer on the card lays entries out.
 */
export function createEntry(
  kind: 'game' | 'folder',
  path: string,
  fields: Readonly<Record<string, string>>,
  fp: Fingerprint,
  system: string
): DocEntry {
  const lines: string[] = []
  lines.push(`${fp.entryIndent}<${kind}>${fp.eol}`)
  lines.push(`${fp.childIndent}<path>${encodeText(path)}</path>${fp.eol}`)

  for (const [tag, value] of Object.entries(fields)) {
    if (tag === 'path') continue
    if (value === '') {
      lines.push(`${fp.childIndent}${renderEmptyElement(tag, fp)}${fp.eol}`)
    } else {
      lines.push(`${fp.childIndent}<${tag}>${encodeText(value)}</${tag}>${fp.eol}`)
    }
  }

  lines.push(`${fp.entryIndent}</${kind}>`)

  // The leading indent belongs to the preceding gap, not the entry slice itself.
  const raw = lines.join('').slice(fp.entryIndent.length)
  return rebuildEntry(raw, kind, system)
}

/** Append an entry to the document, matching the spacing of existing entries. */
export function appendEntry(doc: GamelistDocument, entry: DocEntry): void {
  const fp = doc.fingerprint

  if (doc.entries.length === 0) {
    // With no entries, gaps[0] is the whole file — including `</gameList>`. The entry
    // has to be spliced in *before* that closing tag, or it lands outside the root and
    // the console sees an empty system.
    const text = doc.gaps[0] ?? ''
    const close = text.toLowerCase().lastIndexOf('</gamelist')

    if (close === -1) {
      // No root element to insert into; nothing sensible to do but append.
      doc.entries.push(entry)
      doc.gaps.push('')
      return
    }

    // Cut at the start of the closing tag's own line so its indentation is preserved.
    let cut = close
    while (cut > 0 && (text[cut - 1] === ' ' || text[cut - 1] === '\t')) cut--

    let prologue = text.slice(0, cut)
    if (!prologue.endsWith('\n')) prologue += fp.eol

    doc.gaps = [prologue + fp.entryIndent, fp.eol + text.slice(cut)]
    doc.entries.push(entry)
    return
  }

  // Reuse the separator between the last two entries, or the one before the first.
  const separator = doc.gaps[doc.entries.length - 1] ?? `${fp.eol}${fp.entryIndent}`
  const lastGap = doc.gaps[doc.entries.length] ?? ''

  doc.gaps[doc.entries.length] = separator
  doc.entries.push(entry)
  doc.gaps.push(lastGap)
}

/**
 * Remove an entry by id, collapsing its surrounding gaps into one.
 *
 * Entry `i` sits between `gaps[i]` and `gaps[i+1]`, and exactly one of those must go.
 * Which one is not arbitrary: `gaps[0]` carries the XML declaration and the
 * `<gameList>` open tag, and the final gap carries `</gameList>`. Dropping the wrong
 * one produces a file the console cannot parse.
 */
export function removeEntry(doc: GamelistDocument, entryId: string): boolean {
  const index = doc.entries.findIndex((e) => e.id === entryId)
  if (index === -1) return false

  const isFirst = index === 0
  const isLast = index === doc.entries.length - 1

  doc.entries.splice(index, 1)

  if (isFirst && isLast) {
    // The only entry: both the prologue and the epilogue have to survive.
    const prologue = doc.gaps[0] ?? ''
    const epilogue = doc.gaps[1] ?? ''
    doc.gaps = [prologue.replace(/[ \t]+$/, '') + epilogue]
  } else if (isLast) {
    // Drop the separator that preceded it; the epilogue holds </gameList>.
    doc.gaps.splice(index, 1)
  } else {
    // Drop the separator that followed it; the gap before may be the prologue.
    doc.gaps.splice(index + 1, 1)
  }

  return true
}

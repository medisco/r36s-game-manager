/**
 * Per-file formatting fingerprint.
 *
 * Every gamelist on a real card is written by a different tool, and they disagree on
 * nearly everything cosmetic. On this card alone: `psx` has a UTF-8 BOM and a
 * `standalone="yes"` declaration while all 23 others have neither; `psx` indents with
 * two spaces while the rest use tabs; some write `<releasedate />` and others omit the
 * element entirely.
 *
 * Untouched entries are copied verbatim, so the fingerprint is only consulted when we
 * synthesize something new — a freshly added game, or a field an entry never had.
 * Matching the surrounding style keeps saves reviewable as one-line diffs.
 */

export interface Fingerprint {
  /** Line ending used by the majority of the file. */
  eol: '\n' | '\r\n'
  /** Whitespace preceding a `<game>` element, e.g. '\t' or '  '. */
  entryIndent: string
  /** Whitespace preceding a child element, e.g. '\t\t' or '    '. */
  childIndent: string
  /** How the file writes an element with no content. */
  emptyStyle: 'self-closing-space' | 'self-closing' | 'paired'
  /** True when the file begins with a UTF-8 byte order mark. */
  hasBom: boolean
}

export const DEFAULT_FINGERPRINT: Fingerprint = {
  eol: '\n',
  entryIndent: '\t',
  childIndent: '\t\t',
  emptyStyle: 'self-closing-space',
  hasBom: false
}

/** Trailing run of spaces/tabs on the line that `index` sits on. */
function indentBefore(src: string, index: number): string {
  let i = index
  while (i > 0) {
    const ch = src[i - 1]
    if (ch === ' ' || ch === '\t') i--
    else break
  }
  return src.slice(i, index)
}

/**
 * Derive a fingerprint from the source text plus the span of one representative entry.
 *
 * `entryStart`/`entryEnd` bound a single `<game>` element. When the file has no
 * entries at all, pass -1 for both and the defaults are used for layout.
 */
export function detectFingerprint(
  src: string,
  entryStart: number,
  entryEnd: number,
  hasBom: boolean
): Fingerprint {
  const crlf = (src.match(/\r\n/g) ?? []).length
  const lf = (src.match(/\n/g) ?? []).length
  const eol: '\n' | '\r\n' = crlf > 0 && crlf >= lf / 2 ? '\r\n' : '\n'

  let entryIndent = DEFAULT_FINGERPRINT.entryIndent
  let childIndent = DEFAULT_FINGERPRINT.childIndent

  if (entryStart >= 0) {
    entryIndent = indentBefore(src, entryStart)

    // First child element inside the entry tells us the inner indentation.
    const openTagEnd = src.indexOf('>', entryStart)
    if (openTagEnd !== -1 && openTagEnd < entryEnd) {
      const firstChild = src.indexOf('<', openTagEnd + 1)
      if (firstChild !== -1 && firstChild < entryEnd) {
        childIndent = indentBefore(src, firstChild)
      }
    }
  }

  // Fall back to a derived inner indent when detection produced nothing usable.
  if (childIndent.length <= entryIndent.length) {
    const unit = entryIndent.length > 0 ? entryIndent : '\t'
    childIndent = entryIndent + unit
  }

  const scope = entryStart >= 0 ? src.slice(entryStart, entryEnd) : src
  let emptyStyle: Fingerprint['emptyStyle'] = DEFAULT_FINGERPRINT.emptyStyle
  if (/<[A-Za-z_][\w:.\-]*\s\/>/.test(scope)) emptyStyle = 'self-closing-space'
  else if (/<[A-Za-z_][\w:.\-]*\/>/.test(scope)) emptyStyle = 'self-closing'
  else if (/<([A-Za-z_][\w:.\-]*)><\/\1>/.test(scope)) emptyStyle = 'paired'

  return { eol, entryIndent, childIndent, emptyStyle, hasBom }
}

/** Render an element that has no content, in the file's own style. */
export function renderEmptyElement(tag: string, fp: Fingerprint): string {
  switch (fp.emptyStyle) {
    case 'self-closing':
      return `<${tag}/>`
    case 'paired':
      return `<${tag}></${tag}>`
    case 'self-closing-space':
    default:
      return `<${tag} />`
  }
}

/**
 * A minimal, offset-preserving XML scanner.
 *
 * Why not an XML library: every general-purpose parser discards the information we
 * need most — exact byte offsets, original indentation, attribute order, and whether
 * an empty element was written `<x/>`, `<x />`, or `<x></x>`. We must reproduce a
 * gamelist byte-for-byte when nothing changed, so the scanner reports *spans* into
 * the original source and never reformats anything.
 *
 * Scope is deliberately narrow: the subset of XML that EmulationStation gamelists
 * actually use. It handles comments, CDATA, processing instructions, DOCTYPE,
 * attributes, self-closing elements, and nesting. It does not resolve namespaces
 * or custom entities, neither of which appear in gamelist files.
 */

export interface ElementSpan {
  tag: string
  attrs: Record<string, string>
  /** Attribute names in source order, so a rewrite can preserve it. */
  attrOrder: string[]
  selfClosing: boolean
  /** Index of the opening `<`. */
  start: number
  /** Index one past the final `>`. */
  end: number
  /** Index one past the open tag's `>`. -1 when self-closing. */
  contentStart: number
  /** Index of the closing tag's `<`. -1 when self-closing. */
  contentEnd: number
}

const NAME_START = /[A-Za-z_:]/
const NAME_CHAR = /[A-Za-z0-9_:.\-]/

/**
 * Advance past a non-element construct starting at `i` (`<!--`, `<![CDATA[`, `<!`, `<?`).
 * Returns the index just past it, or -1 if `i` does not start such a construct.
 */
function skipNonElement(src: string, i: number): number {
  if (src.startsWith('<!--', i)) {
    const close = src.indexOf('-->', i + 4)
    return close === -1 ? src.length : close + 3
  }
  if (src.startsWith('<![CDATA[', i)) {
    const close = src.indexOf(']]>', i + 9)
    return close === -1 ? src.length : close + 3
  }
  if (src.startsWith('<?', i)) {
    const close = src.indexOf('?>', i + 2)
    return close === -1 ? src.length : close + 2
  }
  if (src.startsWith('<!', i)) {
    const close = src.indexOf('>', i + 2)
    return close === -1 ? src.length : close + 1
  }
  return -1
}

interface OpenTag {
  tag: string
  attrs: Record<string, string>
  attrOrder: string[]
  selfClosing: boolean
  /** Index one past the `>`. */
  end: number
}

/**
 * Parse an opening (or self-closing) tag whose `<` sits at `i`.
 * Returns null when `i` is not the start of an element open tag.
 */
function parseOpenTag(src: string, i: number): OpenTag | null {
  if (src[i] !== '<') return null
  const first = src[i + 1]
  if (first === undefined || !NAME_START.test(first)) return null

  let j = i + 1
  while (j < src.length) {
    const ch = src[j]!
    if (!NAME_CHAR.test(ch)) break
    j++
  }
  const tag = src.slice(i + 1, j)

  const attrs: Record<string, string> = {}
  const attrOrder: string[] = []

  while (j < src.length) {
    // Skip whitespace between attributes.
    while (j < src.length && /\s/.test(src[j]!)) j++
    if (j >= src.length) break

    if (src[j] === '/' && src[j + 1] === '>') {
      return { tag, attrs, attrOrder, selfClosing: true, end: j + 2 }
    }
    if (src[j] === '>') {
      return { tag, attrs, attrOrder, selfClosing: false, end: j + 1 }
    }

    // Attribute name.
    const nameStart = j
    while (j < src.length && !/[\s=/>]/.test(src[j]!)) j++
    const name = src.slice(nameStart, j)
    if (name.length === 0) {
      // Unparseable byte; skip it rather than spinning forever.
      j++
      continue
    }

    while (j < src.length && /\s/.test(src[j]!)) j++
    if (src[j] !== '=') {
      // Valueless attribute (not valid XML, but be forgiving).
      attrs[name] = ''
      attrOrder.push(name)
      continue
    }
    j++ // past '='
    while (j < src.length && /\s/.test(src[j]!)) j++

    const quote = src[j]
    let value: string
    if (quote === '"' || quote === "'") {
      const close = src.indexOf(quote, j + 1)
      const stop = close === -1 ? src.length : close
      value = src.slice(j + 1, stop)
      j = stop + 1
    } else {
      const valStart = j
      while (j < src.length && !/[\s>]/.test(src[j]!)) j++
      value = src.slice(valStart, j)
    }
    attrs[name] = value
    attrOrder.push(name)
  }

  return null
}

/**
 * Given the content start of an element named `tag`, find the index of its matching
 * `</tag>`. Nested same-name elements are counted; comments and CDATA are skipped so
 * a `</tag>` inside them cannot terminate the search early.
 *
 * Returns -1 when no matching close tag exists before `limit`.
 */
function findCloseTag(src: string, tag: string, contentStart: number, limit: number): number {
  let depth = 0
  let i = contentStart

  while (i < limit) {
    const lt = src.indexOf('<', i)
    if (lt === -1 || lt >= limit) return -1

    const skipped = skipNonElement(src, lt)
    if (skipped !== -1) {
      i = skipped
      continue
    }

    if (src.startsWith('</', lt)) {
      let j = lt + 2
      while (j < src.length && NAME_CHAR.test(src[j]!)) j++
      const closeName = src.slice(lt + 2, j)
      if (closeName === tag) {
        if (depth === 0) return lt
        depth--
      }
      const gt = src.indexOf('>', j)
      i = gt === -1 ? src.length : gt + 1
      continue
    }

    const open = parseOpenTag(src, lt)
    if (!open) {
      i = lt + 1
      continue
    }
    if (open.tag === tag && !open.selfClosing) depth++
    i = open.end
  }
  return -1
}

/**
 * Scan direct child elements within `[from, to)`.
 *
 * `only` optionally restricts results to the given tag names; non-matching elements
 * are still traversed correctly, just not returned.
 */
export function scanElements(
  src: string,
  from: number,
  to: number,
  only?: ReadonlySet<string>
): ElementSpan[] {
  const out: ElementSpan[] = []
  let i = from

  while (i < to) {
    const lt = src.indexOf('<', i)
    if (lt === -1 || lt >= to) break

    const skipped = skipNonElement(src, lt)
    if (skipped !== -1) {
      i = skipped
      continue
    }

    // A closing tag at this level means the enclosing element ended.
    if (src.startsWith('</', lt)) break

    const open = parseOpenTag(src, lt)
    if (!open) {
      i = lt + 1
      continue
    }

    if (open.selfClosing) {
      if (!only || only.has(open.tag)) {
        out.push({
          tag: open.tag,
          attrs: open.attrs,
          attrOrder: open.attrOrder,
          selfClosing: true,
          start: lt,
          end: open.end,
          contentStart: -1,
          contentEnd: -1
        })
      }
      i = open.end
      continue
    }

    const closeAt = findCloseTag(src, open.tag, open.end, to)
    if (closeAt === -1) {
      // Malformed: treat the open tag as empty and keep going.
      i = open.end
      continue
    }
    const closeEnd = src.indexOf('>', closeAt)
    const end = closeEnd === -1 ? to : closeEnd + 1

    if (!only || only.has(open.tag)) {
      out.push({
        tag: open.tag,
        attrs: open.attrs,
        attrOrder: open.attrOrder,
        selfClosing: false,
        start: lt,
        end,
        contentStart: open.end,
        contentEnd: closeAt
      })
    }
    i = end
  }

  return out
}

/** Locate the first element with the given name at or after `from`. */
export function findElement(src: string, tag: string, from = 0): ElementSpan | null {
  let i = from
  while (i < src.length) {
    const lt = src.indexOf('<', i)
    if (lt === -1) return null

    const skipped = skipNonElement(src, lt)
    if (skipped !== -1) {
      i = skipped
      continue
    }

    const open = parseOpenTag(src, lt)
    if (!open) {
      i = lt + 1
      continue
    }
    if (open.tag === tag) {
      if (open.selfClosing) {
        return {
          tag: open.tag,
          attrs: open.attrs,
          attrOrder: open.attrOrder,
          selfClosing: true,
          start: lt,
          end: open.end,
          contentStart: -1,
          contentEnd: -1
        }
      }
      const closeAt = findCloseTag(src, open.tag, open.end, src.length)
      if (closeAt === -1) return null
      const closeEnd = src.indexOf('>', closeAt)
      return {
        tag: open.tag,
        attrs: open.attrs,
        attrOrder: open.attrOrder,
        selfClosing: false,
        start: lt,
        end: closeEnd === -1 ? src.length : closeEnd + 1,
        contentStart: open.end,
        contentEnd: closeAt
      }
    }
    i = open.selfClosing ? open.end : open.end
  }
  return null
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'"
}

/** Decode XML entities for display. Unknown entities are left untouched. */
export function decodeEntities(text: string): string {
  if (!text.includes('&')) return text
  return text.replace(/&(#x?[0-9A-Fa-f]+|[A-Za-z]+);/g, (match, body: string) => {
    if (body.startsWith('#x') || body.startsWith('#X')) {
      const code = Number.parseInt(body.slice(2), 16)
      return Number.isNaN(code) ? match : String.fromCodePoint(code)
    }
    if (body.startsWith('#')) {
      const code = Number.parseInt(body.slice(1), 10)
      return Number.isNaN(code) ? match : String.fromCodePoint(code)
    }
    const named = NAMED_ENTITIES[body]
    return named ?? match
  })
}

/**
 * Encode text for insertion into element content.
 *
 * Only applied to values the user actually changed — untouched values are copied
 * as raw source, so existing escaping is never disturbed.
 */
export function encodeText(text: string): string {
  return text.replace(/[&<>]/g, (ch) => (ch === '&' ? '&amp;' : ch === '<' ? '&lt;' : '&gt;'))
}

/** Encode a value for use inside a double-quoted attribute. */
export function encodeAttr(text: string): string {
  return text.replace(/[&<>"]/g, (ch) =>
    ch === '&' ? '&amp;' : ch === '<' ? '&lt;' : ch === '>' ? '&gt;' : '&quot;'
  )
}

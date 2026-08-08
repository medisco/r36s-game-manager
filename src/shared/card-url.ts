/**
 * The `card://` URL shape, shared so main and renderer cannot drift apart.
 *
 * Main registers a handler for this scheme and serves files from the open card;
 * the renderer just puts these URLs in `<img src>`.
 */

export const CARD_SCHEME = 'card'

/**
 * Build a URL for a media file.
 *
 * `relPath` is a gamelist-style path relative to the system directory, e.g.
 * `./downloaded_images/# Japan #/Foo.png`. Both parts are percent-encoded because
 * real filenames on this card contain spaces, `#`, `&`, and CJK characters.
 */
export function cardUrl(system: string, relPath: string): string {
  return `${CARD_SCHEME}://img/${encodeURIComponent(system)}/${encodeURIComponent(relPath)}`
}

import { useState } from 'react'
import { cardUrl } from '@shared/card-url'

interface Props {
  system: string
  /** Gamelist-relative media path, or empty when the entry has none. */
  relPath: string | undefined
  alt: string
  className?: string
}

/**
 * Box art loaded over the `card://` protocol.
 *
 * A gamelist routinely points at art that is not on the card — 24 of these lists were
 * written by scrapers that assumed a download completed. A missing image is normal, so
 * it renders as a quiet placeholder rather than a broken-image icon.
 */
export function ArtThumb({ system, relPath, alt, className = '' }: Props): JSX.Element {
  const [failed, setFailed] = useState(false)

  if (!relPath || failed) {
    return (
      <div
        className={`flex items-center justify-center bg-ink-700 text-[10px] uppercase tracking-wide text-slate-600 ${className}`}
        title={relPath ? `Missing: ${relPath}` : 'No image'}
      >
        {relPath ? 'missing' : 'no art'}
      </div>
    )
  }

  return (
    <img
      src={cardUrl(system, relPath)}
      alt={alt}
      loading="lazy"
      draggable={false}
      onError={() => setFailed(true)}
      className={`object-contain ${className}`}
    />
  )
}

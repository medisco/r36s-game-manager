import { useMemo } from 'react'
import { selectVisibleRows, useStore } from '../state/store'
import { ArtThumb } from '../components/ArtThumb'

/**
 * Placeholder console preview.
 *
 * A generic EmulationStation "detailed" layout at the R36S's 640×480, good enough to
 * answer "does this name fit, and is the art the right shape". It is deliberately not
 * theme-accurate: rendering the real themes in `E:\themes` means parsing
 * formatVersion 7 with variables, subsets, includes and conditional path chains, which
 * is Spec 2. This component is the seam that engine drops into — same props, same box.
 */
export function PreviewPane(): JSX.Element {
  const system = useStore((s) => s.system)
  const systems = useStore((s) => s.systems)
  const entryId = useStore((s) => s.entryId)
  const entry = useStore((s) => s.entry)
  const index = useStore((s) => s.index)
  const filter = useStore((s) => s.filter)
  const showOnlyMissingArt = useStore((s) => s.showOnlyMissingArt)

  const rows = useMemo(
    () => selectVisibleRows({ index, filter, showOnlyMissingArt }),
    [index, filter, showOnlyMissingArt]
  )

  const displayName = systems.find((s) => s.key === system)?.displayName ?? system ?? ''

  // Show a window of entries around the selection, as the console would.
  const selectedIndex = Math.max(
    0,
    rows.findIndex((r) => r.id === entryId)
  )
  const window = rows.slice(Math.max(0, selectedIndex - 6), Math.max(0, selectedIndex - 6) + 13)

  if (!system) {
    return <div className="flex h-full items-center justify-center text-sm text-slate-600">Select a system.</div>
  }

  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-4">
      {/* 640x480 is the R36S panel resolution; the aspect ratio is the point. */}
      <div
        className="relative overflow-hidden rounded border border-ink-500 bg-[#101018] text-slate-200 shadow-lg"
        style={{ width: 640, height: 480 }}
      >
        <div className="flex h-9 items-center justify-between border-b border-white/10 px-3">
          <span className="text-sm font-semibold uppercase tracking-widest text-slate-300">{displayName}</span>
          <span className="font-mono text-xs text-slate-500">
            {rows.length > 0 ? `${selectedIndex + 1} / ${rows.length}` : '0 / 0'}
          </span>
        </div>

        <div className="flex h-[calc(480px-2.25rem)]">
          <ul className="w-[55%] overflow-hidden py-1">
            {window.map((row) => {
              const isSelected = row.id === entryId
              return (
                <li
                  key={row.id}
                  className={`truncate px-3 py-[3px] text-[13px] ${
                    isSelected ? 'bg-slate-200 font-semibold text-slate-900' : 'text-slate-300'
                  }`}
                >
                  {row.name}
                </li>
              )
            })}
            {window.length === 0 && <li className="px-3 py-1 text-[13px] text-slate-600">No games</li>}
          </ul>

          <div className="flex w-[45%] flex-col gap-2 border-l border-white/10 p-3">
            <ArtThumb
              system={system}
              relPath={entry?.known.image}
              alt={entry?.known.name ?? ''}
              className="h-40 w-full bg-black/30"
            />

            {entry && (
              <dl className="space-y-0.5 text-[11px] text-slate-400">
                <Meta label="Genre" value={entry.known.genre} />
                <Meta label="Players" value={entry.known.players} />
                <Meta label="Developer" value={entry.known.developer} />
                <Meta label="Released" value={formatReleaseDate(entry.known.releasedate)} />
                <Meta label="Rating" value={formatRating(entry.known.rating)} />
              </dl>
            )}

            <p className="mt-1 line-clamp-6 overflow-hidden text-[11px] leading-snug text-slate-400">
              {entry?.known.desc || <span className="italic text-slate-600">No description</span>}
            </p>
          </div>
        </div>
      </div>

      <p className="max-w-[640px] text-center text-xs text-slate-600">
        Generic EmulationStation layout at 640×480. Theme-accurate rendering of your
        installed themes is planned as a separate stage.
      </p>
    </div>
  )
}

function Meta({ label, value }: { label: string; value: string | undefined }): JSX.Element | null {
  if (!value) return null
  return (
    <div className="flex gap-1.5">
      <dt className="text-slate-600">{label}:</dt>
      <dd className="truncate">{value}</dd>
    </div>
  )
}

/** Gamelists store dates as `20020514T000000`. */
function formatReleaseDate(value: string | undefined): string | undefined {
  if (!value || value.length < 8) return undefined
  const year = value.slice(0, 4)
  const month = value.slice(4, 6)
  const day = value.slice(6, 8)
  return `${year}-${month}-${day}`
}

/** Ratings are stored 0..1; the console shows stars. */
function formatRating(value: string | undefined): string | undefined {
  if (!value) return undefined
  const number = Number.parseFloat(value)
  if (Number.isNaN(number)) return value

  const stars = Math.round(number * 5)
  return '★'.repeat(stars) + '☆'.repeat(Math.max(0, 5 - stars))
}

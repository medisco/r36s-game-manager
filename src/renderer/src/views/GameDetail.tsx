import { useEffect, useMemo, useState, type DragEvent } from 'react'
import { EDITABLE_TAGS, type EditableTag, type GameEntry } from '@shared/types'
import { useStore } from '../state/store'
import { ArtThumb } from '../components/ArtThumb'

/** Field layout: label, and whether it needs a multi-line control. */
const FIELDS: Array<{ tag: EditableTag; label: string; multiline?: boolean; hint?: string }> = [
  { tag: 'name', label: 'Name' },
  { tag: 'sortname', label: 'Sort name', hint: 'Overrides alphabetical position on the console' },
  { tag: 'desc', label: 'Description', multiline: true },
  { tag: 'genre', label: 'Genre' },
  { tag: 'developer', label: 'Developer' },
  { tag: 'publisher', label: 'Publisher' },
  { tag: 'players', label: 'Players' },
  { tag: 'rating', label: 'Rating', hint: '0 to 1, e.g. 0.8' },
  { tag: 'releasedate', label: 'Release date', hint: 'YYYYMMDDTHHMMSS' },
  { tag: 'region', label: 'Region' },
  { tag: 'lang', label: 'Language' },
  { tag: 'favorite', label: 'Favorite', hint: 'true or false' }
]

/** Read-only fields worth showing but never editing by hand. */
const READONLY_TAGS = ['playcount', 'lastplayed', 'gametime', 'md5', 'hash', 'crc32'] as const

export function GameDetail(): JSX.Element {
  const entry = useStore((s) => s.entry)
  const system = useStore((s) => s.system)
  const loading = useStore((s) => s.loadingEntry)
  const convention = useStore((s) => s.convention)
  const saveEntry = useStore((s) => s.saveEntry)
  const attachArt = useStore((s) => s.attachArt)
  const pickAndAttachArt = useStore((s) => s.pickAndAttachArt)
  const requestDelete = useStore((s) => s.requestDelete)

  const [draft, setDraft] = useState<Record<string, string>>({})
  const [dragging, setDragging] = useState(false)

  // Reset the form whenever a different game is selected.
  useEffect(() => {
    if (!entry) {
      setDraft({})
      return
    }
    const next: Record<string, string> = {}
    for (const tag of EDITABLE_TAGS) next[tag] = entry.known[tag] ?? ''
    setDraft(next)
  }, [entry])

  const dirtyTags = useMemo(() => {
    if (!entry) return []
    return EDITABLE_TAGS.filter((tag) => (draft[tag] ?? '') !== (entry.known[tag] ?? ''))
  }, [draft, entry])

  if (!system) return <Placeholder text="Select a system." />
  if (loading) return <Placeholder text="Loading…" />
  if (!entry) return <Placeholder text="Select a game to edit its metadata." />

  const handleSave = (): void => {
    const edits: Record<string, string> = {}
    for (const tag of dirtyTags) edits[tag] = draft[tag] ?? ''
    if (Object.keys(edits).length > 0) void saveEntry(edits)
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault()
    setDragging(false)

    const file = event.dataTransfer.files[0]
    if (!file) return

    // Electron exposes the real path on dropped File objects.
    const path = (file as File & { path?: string }).path
    if (path) void attachArt(path)
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`m-3 rounded border-2 border-dashed p-3 transition-colors
          ${dragging ? 'border-accent bg-accent-muted/10' : 'border-ink-500'}`}
      >
        <div className="flex gap-3">
          <ArtThumb
            system={system}
            relPath={entry.known.image}
            alt={entry.known.name ?? entry.path}
            className="h-32 w-24 shrink-0 rounded bg-ink-800"
          />
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-base font-semibold text-slate-100" title={entry.known.name}>
              {entry.known.name ?? '(unnamed)'}
            </h2>
            <p className="mt-0.5 break-all font-mono text-xs text-slate-500">{entry.path}</p>
            <p className="mt-2 text-xs text-slate-500">
              Drop an image here, or{' '}
              <button type="button" className="text-accent hover:underline" onClick={() => void pickAndAttachArt()}>
                browse…
              </button>
            </p>
            {convention && (
              <p className="mt-1 text-[11px] text-slate-600">
                Art goes to <span className="font-mono">{convention.imageDir}/</span>
                {convention.isFallback && ' (no existing art to learn from)'}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="space-y-3 px-3 pb-3">
        {FIELDS.map(({ tag, label, multiline, hint }) => (
          <div key={tag}>
            <label className="field-label" htmlFor={`field-${tag}`}>
              {label}
              {dirtyTags.includes(tag) && <span className="ml-1 text-accent">•</span>}
            </label>
            {multiline ? (
              <textarea
                id={`field-${tag}`}
                rows={5}
                value={draft[tag] ?? ''}
                onChange={(e) => setDraft((d) => ({ ...d, [tag]: e.target.value }))}
                className="field-input resize-y"
              />
            ) : (
              <input
                id={`field-${tag}`}
                type="text"
                value={draft[tag] ?? ''}
                onChange={(e) => setDraft((d) => ({ ...d, [tag]: e.target.value }))}
                className="field-input"
              />
            )}
            {hint && <p className="mt-0.5 text-[11px] text-slate-600">{hint}</p>}
          </div>
        ))}

        <ReadOnlyFields entry={entry} />
        <ExtraFields entry={entry} />
      </div>

      <div className="sticky bottom-0 mt-auto flex items-center gap-2 border-t border-ink-600 bg-ink-800 p-3">
        <button type="button" className="btn-primary" onClick={handleSave} disabled={dirtyTags.length === 0}>
          {dirtyTags.length === 0 ? 'Saved' : `Save ${dirtyTags.length} change${dirtyTags.length === 1 ? '' : 's'}`}
        </button>
        <button type="button" className="btn-danger ml-auto" onClick={() => void requestDelete()}>
          Delete game…
        </button>
      </div>
    </div>
  )
}

function ReadOnlyFields({ entry }: { entry: GameEntry }): JSX.Element | null {
  const present = READONLY_TAGS.filter((tag) => entry.known[tag] !== undefined)
  if (present.length === 0) return null

  return (
    <details className="rounded border border-ink-600 bg-ink-800/50 p-2">
      <summary className="cursor-pointer text-xs font-medium uppercase tracking-wide text-slate-500">
        Statistics and hashes ({present.length})
      </summary>
      <dl className="mt-2 space-y-1">
        {present.map((tag) => (
          <div key={tag} className="flex gap-2 text-xs">
            <dt className="w-24 shrink-0 text-slate-600">{tag}</dt>
            <dd className="break-all font-mono text-slate-400">{entry.known[tag]}</dd>
          </div>
        ))}
      </dl>
    </details>
  )
}

/**
 * Tags this app does not model.
 *
 * Shown read-only rather than hidden, because on this card they are load-bearing:
 * the PSP list stores its real titles in `zh_CN`/`en_US` and its launcher keys in
 * `gameid`/`timer`. They are preserved byte-for-byte on save; surfacing them is how
 * you can confirm that.
 */
function ExtraFields({ entry }: { entry: GameEntry }): JSX.Element | null {
  if (entry.extra.length === 0) return null

  return (
    <details className="rounded border border-ink-600 bg-ink-800/50 p-2">
      <summary className="cursor-pointer text-xs font-medium uppercase tracking-wide text-slate-500">
        Extra fields ({entry.extra.length}) — preserved on save
      </summary>
      <dl className="mt-2 space-y-1">
        {entry.extra.map((field, i) => (
          <div key={`${field.tag}-${i}`} className="flex gap-2 text-xs">
            <dt className="w-24 shrink-0 text-slate-600">{field.tag}</dt>
            <dd className="break-all font-mono text-slate-400">
              {field.value || <span className="italic text-slate-600">(empty)</span>}
              {field.attrs && (
                <span className="ml-1 text-slate-600">
                  {Object.entries(field.attrs)
                    .map(([k, v]) => `${k}="${v}"`)
                    .join(' ')}
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </details>
  )
}

function Placeholder({ text }: { text: string }): JSX.Element {
  return <div className="flex h-full items-center justify-center p-6 text-sm text-slate-600">{text}</div>
}

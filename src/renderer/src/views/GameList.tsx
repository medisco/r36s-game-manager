import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { FixedSizeList, type ListChildComponentProps } from 'react-window'
import type { GameIndexItem } from '@shared/types'
import { selectVisibleRows, useStore } from '../state/store'

const ROW_HEIGHT = 32

interface RowData {
  rows: GameIndexItem[]
  selectedId: string | null
  onSelect: (id: string) => void
}

function Row({ index, style, data }: ListChildComponentProps<RowData>): JSX.Element {
  const item = data.rows[index]!
  const isSelected = item.id === data.selectedId

  return (
    <button
      type="button"
      style={style}
      onClick={() => data.onSelect(item.id)}
      className={`flex w-full items-center gap-2 px-3 text-left text-sm
        ${isSelected ? 'bg-accent-muted/30 text-slate-100' : 'text-slate-300 hover:bg-ink-700'}`}
    >
      {/* Art status as a dot, so thousands of rows stay scannable at a glance. */}
      <span
        className={`h-1.5 w-1.5 shrink-0 rounded-full ${item.hasImage ? 'bg-emerald-500' : 'bg-ink-400'}`}
        title={item.hasImage ? 'Has box art' : 'No box art'}
      />
      <span
        className={`truncate ${item.romExists ? '' : 'text-red-400 line-through'}`}
        title={item.romExists ? item.path : `ROM file missing: ${item.path}`}
      >
        {item.name}
      </span>
      {item.kind === 'folder' ? (
        <span className="ml-auto shrink-0 text-[10px] uppercase text-slate-600">folder</span>
      ) : (
        item.group && (
          <span className="ml-auto shrink-0 max-w-[40%] truncate text-xs text-slate-600" title={item.group}>
            {item.group}
          </span>
        )
      )}
    </button>
  )
}

/** Track an element's pixel size, so react-window can be given explicit dimensions. */
function useElementSize(ref: RefObject<HTMLElement>): { width: number; height: number } {
  const [size, setSize] = useState({ width: 0, height: 0 })

  useEffect(() => {
    const element = ref.current
    if (!element) return

    const update = (): void => setSize({ width: element.clientWidth, height: element.clientHeight })
    const observer = new ResizeObserver(update)
    observer.observe(element)
    update()

    return () => observer.disconnect()
  }, [ref])

  return size
}

/**
 * The game list.
 *
 * Virtualized because a single system on this card holds 3,675 entries and `mame`
 * holds 1,888 — rendering them all would make every keystroke in the filter janky.
 */
export function GameList(): JSX.Element {
  const index = useStore((s) => s.index)
  const filter = useStore((s) => s.filter)
  const showOnlyMissingArt = useStore((s) => s.showOnlyMissingArt)
  const entryId = useStore((s) => s.entryId)
  const system = useStore((s) => s.system)
  const loadingSystem = useStore((s) => s.loadingSystem)
  const selectEntry = useStore((s) => s.selectEntry)
  const setFilter = useStore((s) => s.setFilter)
  const toggleMissingArt = useStore((s) => s.toggleMissingArt)
  const addRoms = useStore((s) => s.addRoms)

  const rows = useMemo(
    () => selectVisibleRows({ index, filter, showOnlyMissingArt }),
    [index, filter, showOnlyMissingArt]
  )

  const containerRef = useRef<HTMLDivElement>(null)
  const size = useElementSize(containerRef)

  const data: RowData = useMemo(
    () => ({ rows, selectedId: entryId, onSelect: (id) => void selectEntry(id) }),
    [rows, entryId, selectEntry]
  )

  const withArt = useMemo(() => index.filter((i) => i.hasImage).length, [index])
  const missingRoms = useMemo(() => index.filter((i) => !i.romExists).length, [index])

  return (
    <section className="flex h-full min-w-0 flex-1 flex-col border-r border-ink-600">
      <header className="border-b border-ink-600 p-2">
        <div className="flex gap-2">
          <input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder={system ? `Search ${index.length} games…` : 'Select a system'}
            disabled={!system}
            className="field-input"
          />
          <button type="button" className="btn-ghost shrink-0" onClick={() => void addRoms()} disabled={!system}>
            Add ROMs…
          </button>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500">
          <label className="flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={showOnlyMissingArt}
              onChange={toggleMissingArt}
              className="accent-accent"
            />
            Missing art only
          </label>
          <span>
            {withArt}/{index.length} with art
          </span>
          {missingRoms > 0 && <span className="text-red-400">{missingRoms} missing ROMs</span>}
          {rows.length !== index.length && <span>· {rows.length} shown</span>}
        </div>
      </header>

      <div ref={containerRef} className="min-h-0 flex-1">
        {loadingSystem ? (
          <p className="p-4 text-sm text-slate-500">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="p-4 text-sm text-slate-500">
            {system ? 'No games match.' : 'Select a system to begin.'}
          </p>
        ) : (
          size.height > 0 && (
            <FixedSizeList
              height={size.height}
              width={size.width}
              itemCount={rows.length}
              itemSize={ROW_HEIGHT}
              itemData={data}
              overscanCount={12}
            >
              {Row}
            </FixedSizeList>
          )
        )}
      </div>
    </section>
  )
}

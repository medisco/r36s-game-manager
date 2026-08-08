import { useMemo, useState } from 'react'
import { useStore } from '../state/store'

/**
 * The system sidebar.
 *
 * A card carries ~110 directories but only a couple of dozen hold games, so systems
 * with content sort to the top and empty ones are collapsed behind a toggle. Without
 * that, the list you actually use is buried among 80 empty folders.
 */
export function SystemList(): JSX.Element {
  const systems = useStore((s) => s.systems)
  const selected = useStore((s) => s.system)
  const selectSystem = useStore((s) => s.selectSystem)

  const [query, setQuery] = useState('')
  const [showEmpty, setShowEmpty] = useState(false)

  const { populated, empty } = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const matches = systems.filter(
      (s) => needle === '' || s.displayName.toLowerCase().includes(needle) || s.key.includes(needle)
    )
    return {
      populated: matches.filter((s) => s.gameCount > 0),
      empty: matches.filter((s) => s.gameCount === 0)
    }
  }, [systems, query])

  const visible = showEmpty ? [...populated, ...empty] : populated

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-ink-600 bg-ink-800">
      <div className="border-b border-ink-600 p-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter systems…"
          className="field-input"
        />
      </div>

      <ul className="flex-1 overflow-y-auto">
        {visible.map((system) => {
          const isSelected = system.key === selected
          return (
            <li key={system.key}>
              <button
                type="button"
                onClick={() => void selectSystem(system.key)}
                className={`flex w-full items-baseline justify-between gap-2 px-3 py-2 text-left text-sm
                  ${isSelected ? 'bg-accent-muted/25 text-slate-100' : 'text-slate-300 hover:bg-ink-700'}`}
              >
                <span className="truncate" title={`${system.displayName} (${system.key})`}>
                  {system.displayName}
                </span>
                <span className="shrink-0 font-mono text-xs text-slate-500">
                  {system.gameCount > 0 ? system.gameCount : '—'}
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      {empty.length > 0 && (
        <button
          type="button"
          onClick={() => setShowEmpty((v) => !v)}
          className="border-t border-ink-600 px-3 py-2 text-left text-xs text-slate-500 hover:text-slate-300"
        >
          {showEmpty ? 'Hide' : 'Show'} {empty.length} empty system
          {empty.length === 1 ? '' : 's'}
        </button>
      )}
    </aside>
  )
}

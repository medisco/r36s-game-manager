import { useMemo } from 'react'
import type { HealthIssue, HealthIssueKind } from '@shared/types'
import { useStore } from '../state/store'

const KIND_LABELS: Record<HealthIssueKind, { title: string; explain: string; tone: string }> = {
  'missing-rom': {
    title: 'Missing ROMs',
    explain: 'Listed in gamelist.xml but the file is not on the card. These show on the console and fail to launch.',
    tone: 'text-red-400'
  },
  'broken-image': {
    title: 'Broken art references',
    explain: 'The <image> tag points at a file that does not exist. The console shows no box art.',
    tone: 'text-amber-400'
  },
  'orphan-rom': {
    title: 'Uncatalogued ROMs',
    explain: 'On the card but absent from gamelist.xml. Most themes still list these, using the raw filename.',
    tone: 'text-sky-400'
  },
  'unreferenced-art': {
    title: 'Unreferenced art',
    explain: 'Image files no entry points at. Safe to delete if you want the space back.',
    tone: 'text-slate-400'
  }
}

const KIND_ORDER: HealthIssueKind[] = ['missing-rom', 'broken-image', 'orphan-rom', 'unreferenced-art']

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let value = bytes / 1024
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit++
  }
  return `${value.toFixed(value >= 100 ? 0 : 1)} ${units[unit]}`
}

/**
 * What the gamelist claims versus what is on the card.
 *
 * Nothing here modifies anything — it is a report. Acting on it is a deliberate
 * separate step, because "delete 4,000 unreferenced files" is not a button anyone
 * should press by accident.
 */
export function HealthPanel(): JSX.Element {
  const system = useStore((s) => s.system)
  const health = useStore((s) => s.health)
  const loading = useStore((s) => s.loadingHealth)
  const loadHealth = useStore((s) => s.loadHealth)

  const grouped = useMemo(() => {
    const map = new Map<HealthIssueKind, HealthIssue[]>()
    for (const issue of health?.issues ?? []) {
      const list = map.get(issue.kind) ?? []
      list.push(issue)
      map.set(issue.kind, list)
    }
    return map
  }, [health])

  if (!system) return <Placeholder text="Select a system." />
  if (loading) return <Placeholder text="Comparing gamelist against the card…" />
  if (!health) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6">
        <p className="text-sm text-slate-500">No report yet for this system.</p>
        <button type="button" className="btn-primary" onClick={() => void loadHealth()}>
          Scan {system}
        </button>
      </div>
    )
  }

  return (
    <div className="h-full overflow-y-auto p-3">
      <header className="mb-3 flex items-baseline justify-between">
        <h2 className="text-sm font-semibold text-slate-200">
          {health.issues.length === 0 ? 'No issues found' : `${health.issues.length} issues`}
        </h2>
        <button type="button" className="text-xs text-accent hover:underline" onClick={() => void loadHealth()}>
          Rescan
        </button>
      </header>

      {health.reclaimableBytes > 0 && (
        <p className="mb-3 rounded border border-ink-500 bg-ink-800 px-3 py-2 text-xs text-slate-400">
          <span className="font-semibold text-slate-200">{formatBytes(health.reclaimableBytes)}</span> of
          unreferenced art could be reclaimed.
        </p>
      )}

      {KIND_ORDER.map((kind) => {
        const issues = grouped.get(kind)
        if (!issues || issues.length === 0) return null
        const meta = KIND_LABELS[kind]

        return (
          <details key={kind} className="mb-2 rounded border border-ink-600 bg-ink-800/50">
            <summary className="cursor-pointer px-3 py-2 text-sm">
              <span className={`font-medium ${meta.tone}`}>{meta.title}</span>
              <span className="ml-2 font-mono text-xs text-slate-500">{issues.length}</span>
            </summary>
            <p className="px-3 pb-2 text-xs text-slate-500">{meta.explain}</p>
            <ul className="max-h-64 overflow-y-auto border-t border-ink-600">
              {issues.slice(0, 500).map((issue, i) => (
                <li
                  key={`${issue.relPath}-${i}`}
                  className="flex items-baseline gap-2 px-3 py-1 font-mono text-[11px] text-slate-400"
                >
                  <span className="truncate" title={issue.relPath}>
                    {issue.relPath}
                  </span>
                  {issue.bytes !== undefined && issue.bytes > 0 && (
                    <span className="ml-auto shrink-0 text-slate-600">{formatBytes(issue.bytes)}</span>
                  )}
                </li>
              ))}
              {issues.length > 500 && (
                <li className="px-3 py-1 text-[11px] italic text-slate-600">
                  …and {issues.length - 500} more (list truncated for display)
                </li>
              )}
            </ul>
          </details>
        )
      })}
    </div>
  )
}

function Placeholder({ text }: { text: string }): JSX.Element {
  return <div className="flex h-full items-center justify-center p-6 text-sm text-slate-600">{text}</div>
}

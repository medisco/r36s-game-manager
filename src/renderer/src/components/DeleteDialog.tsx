import { useStore } from '../state/store'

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
 * Delete confirmation.
 *
 * Lists the exact files that will be removed rather than describing them, because a
 * PSX delete is a 700 MB irreversible act and "Delete this game?" does not convey
 * that. The plan comes from main, computed against current on-card state.
 */
export function DeleteDialog(): JSX.Element | null {
  const plan = useStore((s) => s.deletePlan)
  const confirmDelete = useStore((s) => s.confirmDelete)
  const cancelDelete = useStore((s) => s.cancelDelete)

  if (!plan) return null

  const files = [...(plan.romPath ? [plan.romPath] : []), ...plan.mediaPaths]

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-title"
    >
      <div className="w-full max-w-xl rounded border border-ink-500 bg-ink-800 p-4 shadow-2xl">
        <h2 id="delete-title" className="text-base font-semibold text-slate-100">
          Delete this game?
        </h2>
        <p className="mt-1 text-sm text-slate-400">
          This permanently removes {files.length} file{files.length === 1 ? '' : 's'} from the card and
          the entry from <span className="font-mono">gamelist.xml</span>. The gamelist is backed up
          first; the files themselves are not recoverable.
        </p>

        {files.length === 0 ? (
          <p className="mt-3 rounded border border-ink-600 bg-ink-900 px-3 py-2 text-xs text-slate-500">
            No files found on the card — only the gamelist entry will be removed.
          </p>
        ) : (
          <ul className="mt-3 max-h-64 overflow-y-auto rounded border border-ink-600 bg-ink-900">
            {files.map((path) => (
              <li key={path} className="break-all px-3 py-1.5 font-mono text-[11px] text-slate-400">
                {path}
              </li>
            ))}
          </ul>
        )}

        <p className="mt-3 text-sm text-slate-300">
          Frees <span className="font-semibold">{formatBytes(plan.totalBytes)}</span>.
        </p>

        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={cancelDelete}>
            Cancel
          </button>
          <button type="button" className="btn-danger" onClick={() => void confirmDelete()}>
            Delete permanently
          </button>
        </div>
      </div>
    </div>
  )
}

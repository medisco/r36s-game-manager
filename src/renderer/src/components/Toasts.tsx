import { useEffect } from 'react'
import { useStore } from '../state/store'

/** Transient status messages and long-running transfer progress. */
export function Toasts(): JSX.Element | null {
  const error = useStore((s) => s.error)
  const notice = useStore((s) => s.notice)
  const progress = useStore((s) => s.progress)
  const dismissError = useStore((s) => s.dismissError)
  const dismissNotice = useStore((s) => s.dismissNotice)

  // Successes fade on their own; errors stay until acknowledged.
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(dismissNotice, 6000)
    return () => clearTimeout(timer)
  }, [notice, dismissNotice])

  if (!error && !notice && !progress) return null

  const percent =
    progress && progress.totalBytes > 0
      ? Math.min(100, Math.round((progress.bytesCopied / progress.totalBytes) * 100))
      : 0

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-40 flex w-96 flex-col gap-2">
      {progress && progress.completed < progress.total && (
        <div className="pointer-events-auto rounded border border-ink-500 bg-ink-800 p-3 shadow-lg">
          <p className="truncate text-xs text-slate-400" title={progress.currentFile}>
            Copying {progress.completed + 1} of {progress.total}
          </p>
          <div className="mt-2 h-1.5 overflow-hidden rounded bg-ink-600">
            <div className="h-full bg-accent transition-[width]" style={{ width: `${percent}%` }} />
          </div>
        </div>
      )}

      {notice && (
        <button
          type="button"
          onClick={dismissNotice}
          className="pointer-events-auto rounded border border-emerald-900 bg-emerald-950/80 p-3 text-left text-xs text-emerald-200 shadow-lg"
        >
          {notice}
        </button>
      )}

      {error && (
        <button
          type="button"
          onClick={dismissError}
          className="pointer-events-auto rounded border border-red-900 bg-red-950/90 p-3 text-left text-xs text-red-200 shadow-lg"
        >
          <span className="font-semibold">Error</span>
          <span className="mt-0.5 block break-words">{error}</span>
          <span className="mt-1 block text-red-400/70">Click to dismiss</span>
        </button>
      )}
    </div>
  )
}

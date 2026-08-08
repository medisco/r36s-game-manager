import { useStore } from '../state/store'

/**
 * Shown until a card is open.
 *
 * Detection scores every mount point by how many system directories it holds, so the
 * drive letter never has to be typed and the same build works on a machine where the
 * card mounts as `/Volumes/ROMS`.
 */
export function CardPicker(): JSX.Element {
  const detected = useStore((s) => s.detected)
  const recents = useStore((s) => s.recents)
  const loading = useStore((s) => s.loadingCard)
  const openCard = useStore((s) => s.openCard)
  const pickFolder = useStore((s) => s.pickFolder)
  const init = useStore((s) => s.init)

  return (
    <div className="flex h-full items-center justify-center p-8">
      <div className="w-full max-w-lg">
        <h1 className="text-2xl font-semibold text-slate-100">R36S Game Manager</h1>
        <p className="mt-1 text-sm text-slate-500">
          Select the ROMS partition of your SD card.
        </p>

        {loading && <p className="mt-6 text-sm text-slate-400">Scanning drives…</p>}

        {!loading && detected.length > 0 && (
          <section className="mt-6">
            <h2 className="field-label">Detected cards</h2>
            <ul className="space-y-2">
              {detected.map((card) => (
                <li key={card.rootPath}>
                  <button
                    type="button"
                    onClick={() => void openCard(card.rootPath)}
                    className="w-full rounded border border-ink-500 bg-ink-800 px-3 py-2.5 text-left hover:border-accent"
                  >
                    <span className="font-mono text-sm text-slate-200">{card.rootPath}</span>
                    <span className="ml-2 text-xs text-slate-500">
                      {card.matchedSystems} systems recognised
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {!loading && detected.length === 0 && (
          <p className="mt-6 rounded border border-ink-500 bg-ink-800 px-3 py-2.5 text-sm text-slate-400">
            No card detected. Make sure it is mounted, then rescan — or pick the folder
            by hand.
          </p>
        )}

        {recents.length > 0 && (
          <section className="mt-6">
            <h2 className="field-label">Recent</h2>
            <ul className="space-y-1">
              {recents.map((path) => (
                <li key={path}>
                  <button
                    type="button"
                    onClick={() => void openCard(path)}
                    className="font-mono text-xs text-slate-500 hover:text-accent"
                  >
                    {path}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="mt-8 flex gap-2">
          <button type="button" className="btn-primary" onClick={() => void pickFolder()}>
            Choose folder…
          </button>
          <button type="button" className="btn-ghost" onClick={() => void init()} disabled={loading}>
            Rescan drives
          </button>
        </div>
      </div>
    </div>
  )
}

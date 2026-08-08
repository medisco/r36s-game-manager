import { useEffect } from 'react'
import { useStore, type Pane } from './state/store'
import { CardPicker } from './views/CardPicker'
import { SystemList } from './views/SystemList'
import { GameList } from './views/GameList'
import { GameDetail } from './views/GameDetail'
import { PreviewPane } from './views/PreviewPane'
import { HealthPanel } from './views/HealthPanel'
import { DeleteDialog } from './components/DeleteDialog'
import { Toasts } from './components/Toasts'

const PANES: Array<{ id: Pane; label: string }> = [
  { id: 'details', label: 'Details' },
  { id: 'preview', label: 'Console preview' },
  { id: 'health', label: 'Health' }
]

export function App(): JSX.Element {
  const card = useStore((s) => s.card)
  const pane = useStore((s) => s.pane)
  const setPane = useStore((s) => s.setPane)
  const init = useStore((s) => s.init)
  const setProgress = useStore((s) => s.setProgress)

  useEffect(() => {
    void init()
  }, [init])

  useEffect(() => window.api.onTransferProgress(setProgress), [setProgress])

  if (!card) {
    return (
      <>
        <CardPicker />
        <Toasts />
      </>
    )
  }

  return (
    <div className="flex h-full flex-col">
      <TitleBar />

      <div className="flex min-h-0 flex-1">
        <SystemList />
        <GameList />

        <section className="flex h-full w-[46%] min-w-[420px] flex-col bg-ink-800">
          <nav className="flex shrink-0 border-b border-ink-600">
            {PANES.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => setPane(id)}
                className={`px-4 py-2 text-sm transition-colors ${
                  pane === id
                    ? 'border-b-2 border-accent text-slate-100'
                    : 'border-b-2 border-transparent text-slate-500 hover:text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="min-h-0 flex-1">
            {pane === 'details' && <GameDetail />}
            {pane === 'preview' && <PreviewPane />}
            {pane === 'health' && <HealthPanel />}
          </div>
        </section>
      </div>

      <DeleteDialog />
      <Toasts />
    </div>
  )
}

function TitleBar(): JSX.Element {
  const card = useStore((s) => s.card)
  const systems = useStore((s) => s.systems)
  const pickFolder = useStore((s) => s.pickFolder)

  const totalGames = systems.reduce((sum, s) => sum + s.gameCount, 0)
  const populated = systems.filter((s) => s.gameCount > 0).length

  return (
    <header className="flex shrink-0 items-center gap-3 border-b border-ink-600 bg-ink-800 px-3 py-2">
      <span className="text-sm font-semibold text-slate-200">R36S Game Manager</span>
      <span className="font-mono text-xs text-slate-500">{card?.rootPath}</span>
      <span className="text-xs text-slate-600">
        {populated} systems · {totalGames.toLocaleString()} games
      </span>
      <button type="button" className="btn-ghost ml-auto" onClick={() => void pickFolder()}>
        Change card…
      </button>
    </header>
  )
}

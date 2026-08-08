/**
 * Renderer state.
 *
 * Holds only what the UI needs to draw. The card itself is the source of truth and
 * lives in main; after any write, the affected slice is re-fetched rather than patched
 * locally, so the screen can never drift from what is on disk.
 */

import { create } from 'zustand'
import type {
  CardInfo,
  DeletePlan,
  GameEntry,
  GameIndexItem,
  HealthReport,
  MediaConvention,
  SystemInfo,
  TransferProgress
} from '@shared/types'

export type Pane = 'details' | 'preview' | 'health'

interface State {
  // Card
  card: CardInfo | null
  systems: SystemInfo[]
  detected: CardInfo[]
  recents: string[]
  loadingCard: boolean

  // Selected system
  system: string | null
  index: GameIndexItem[]
  convention: MediaConvention | null
  loadingSystem: boolean

  // Selected game
  entryId: string | null
  entry: GameEntry | null
  loadingEntry: boolean

  // UI
  pane: Pane
  filter: string
  showOnlyMissingArt: boolean
  health: HealthReport | null
  loadingHealth: boolean
  progress: TransferProgress | null
  deletePlan: DeletePlan | null
  error: string | null
  notice: string | null

  // Actions
  init(): Promise<void>
  openCard(rootPath: string): Promise<void>
  pickFolder(): Promise<void>
  selectSystem(system: string): Promise<void>
  selectEntry(entryId: string): Promise<void>
  saveEntry(edits: Record<string, string>): Promise<void>
  attachArt(sourcePath: string): Promise<void>
  pickAndAttachArt(): Promise<void>
  addRoms(): Promise<void>
  requestDelete(): Promise<void>
  confirmDelete(): Promise<void>
  cancelDelete(): void
  loadHealth(): Promise<void>
  setPane(pane: Pane): void
  setFilter(filter: string): void
  toggleMissingArt(): void
  setProgress(progress: TransferProgress | null): void
  dismissError(): void
  dismissNotice(): void
}

/** Turn an unknown thrown value into something worth showing a user. */
function describeError(error: unknown): string {
  if (error instanceof Error) {
    // Electron prefixes IPC errors with the handler frame; the tail is the real message.
    const match = /Error: (.*)$/s.exec(error.message)
    return (match?.[1] ?? error.message).trim()
  }
  return String(error)
}

export const useStore = create<State>((set, get) => ({
  card: null,
  systems: [],
  detected: [],
  recents: [],
  loadingCard: false,

  system: null,
  index: [],
  convention: null,
  loadingSystem: false,

  entryId: null,
  entry: null,
  loadingEntry: false,

  pane: 'details',
  filter: '',
  showOnlyMissingArt: false,
  health: null,
  loadingHealth: false,
  progress: null,
  deletePlan: null,
  error: null,
  notice: null,

  async init() {
    set({ loadingCard: true })
    try {
      const [detected, recents] = await Promise.all([window.api.detectCards(), window.api.getRecents()])
      set({ detected, recents })

      // Auto-open when there is exactly one obvious candidate.
      if (detected.length === 1 && detected[0]) {
        await get().openCard(detected[0].rootPath)
      }
    } catch (error) {
      set({ error: describeError(error) })
    } finally {
      set({ loadingCard: false })
    }
  },

  async openCard(rootPath) {
    set({ loadingCard: true, error: null })
    try {
      const { info, systems } = await window.api.openCard(rootPath)
      set({
        card: info,
        systems,
        system: null,
        index: [],
        entry: null,
        entryId: null,
        health: null
      })

      // Land on the biggest system so the app opens with something to look at.
      const biggest = [...systems].sort((a, b) => b.gameCount - a.gameCount)[0]
      if (biggest && biggest.gameCount > 0) await get().selectSystem(biggest.key)
    } catch (error) {
      set({ error: describeError(error) })
    } finally {
      set({ loadingCard: false })
    }
  },

  async pickFolder() {
    try {
      const picked = await window.api.pickFolder()
      if (picked) await get().openCard(picked)
    } catch (error) {
      set({ error: describeError(error) })
    }
  },

  async selectSystem(system) {
    set({ loadingSystem: true, system, entry: null, entryId: null, health: null, filter: '' })
    try {
      const { index, convention, withArtCount } = await window.api.openSystem(system)
      set((state) => ({
        index,
        convention,
        systems: state.systems.map((s) =>
          s.key === system ? { ...s, gameCount: index.length, withArtCount } : s
        )
      }))
    } catch (error) {
      set({ error: describeError(error) })
    } finally {
      set({ loadingSystem: false })
    }
  },

  async selectEntry(entryId) {
    const system = get().system
    if (!system) return

    set({ entryId, loadingEntry: true })
    try {
      const entry = await window.api.getEntry(system, entryId)
      set({ entry })
    } catch (error) {
      set({ error: describeError(error) })
    } finally {
      set({ loadingEntry: false })
    }
  },

  async saveEntry(edits) {
    const { system, entryId } = get()
    if (!system || !entryId) return

    try {
      const result = await window.api.saveEntry(system, entryId, edits)
      set({
        notice: result.backupPath
          ? `Saved. Original backed up to ${result.backupPath}`
          : 'Saved.'
      })
      // Re-read both the row list and the entry so the UI matches the file.
      await get().selectSystem(system)
      await get().selectEntry(entryId)
    } catch (error) {
      set({ error: describeError(error) })
    }
  },

  async attachArt(sourcePath) {
    const { system, entryId } = get()
    if (!system || !entryId) return

    try {
      const { imagePath } = await window.api.setArt(system, entryId, sourcePath)
      set({ notice: `Art saved to ${imagePath}` })
      await get().selectSystem(system)
      await get().selectEntry(entryId)
    } catch (error) {
      set({ error: describeError(error) })
    }
  },

  async pickAndAttachArt() {
    try {
      const picked = await window.api.pickImage()
      if (picked) await get().attachArt(picked)
    } catch (error) {
      set({ error: describeError(error) })
    }
  },

  async addRoms() {
    const system = get().system
    if (!system) return

    try {
      const sources = await window.api.pickRoms(system)
      if (sources.length === 0) return

      const result = await window.api.addRoms(system, sources, '')
      const parts = [`Added ${result.added.length} file${result.added.length === 1 ? '' : 's'}.`]
      if (result.skipped.length > 0) parts.push(`${result.skipped.length} skipped (already present).`)
      set({ notice: parts.join(' '), progress: null })

      await get().selectSystem(system)
    } catch (error) {
      set({ error: describeError(error), progress: null })
    }
  },

  async requestDelete() {
    const { system, entryId } = get()
    if (!system || !entryId) return

    try {
      const plan = await window.api.getDeletePlan(system, entryId)
      set({ deletePlan: plan })
    } catch (error) {
      set({ error: describeError(error) })
    }
  },

  async confirmDelete() {
    const { system, entryId } = get()
    if (!system || !entryId) return

    set({ deletePlan: null })
    try {
      const result = await window.api.deleteEntry(system, entryId)
      const failed = result.failed.length > 0 ? ` ${result.failed.length} file(s) could not be removed.` : ''
      set({
        notice: `Deleted ${result.deleted.length} file(s).${failed}`,
        entry: null,
        entryId: null
      })
      await get().selectSystem(system)
    } catch (error) {
      set({ error: describeError(error) })
    }
  },

  cancelDelete() {
    set({ deletePlan: null })
  },

  async loadHealth() {
    const system = get().system
    if (!system) return

    set({ loadingHealth: true })
    try {
      const health = await window.api.getHealth(system)
      set({ health })
    } catch (error) {
      set({ error: describeError(error) })
    } finally {
      set({ loadingHealth: false })
    }
  },

  setPane(pane) {
    set({ pane })
    if (pane === 'health' && !get().health) void get().loadHealth()
  },

  setFilter(filter) {
    set({ filter })
  },

  toggleMissingArt() {
    set((state) => ({ showOnlyMissingArt: !state.showOnlyMissingArt }))
  },

  setProgress(progress) {
    set({ progress })
  },

  dismissError() {
    set({ error: null })
  },

  dismissNotice() {
    set({ notice: null })
  }
}))

/** The slice of state that determines which rows are visible. */
export interface RowFilter {
  index: GameIndexItem[]
  filter: string
  showOnlyMissingArt: boolean
}

/** Rows matching the current filter and art toggle. */
export function selectVisibleRows({ index, filter, showOnlyMissingArt }: RowFilter): GameIndexItem[] {
  const needle = filter.trim().toLowerCase()

  return index.filter((item) => {
    if (showOnlyMissingArt && item.hasImage) return false
    if (needle === '') return true
    return item.name.toLowerCase().includes(needle) || item.path.toLowerCase().includes(needle)
  })
}

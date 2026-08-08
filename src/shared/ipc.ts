/**
 * The IPC contract between main and renderer.
 *
 * Channel names live here as a single source of truth so a typo in one process
 * becomes a type error rather than a handler that silently never fires.
 */

import type {
  CardInfo,
  DeletePlan,
  GameEntry,
  GameIndexItem,
  HealthReport,
  MediaConvention,
  SaveResult,
  SystemInfo,
  TransferProgress
} from './types'

export const IPC = {
  detectCards: 'card:detect',
  pickFolder: 'card:pick-folder',
  openCard: 'card:open',
  getRecents: 'card:recents',
  openSystem: 'system:open',
  getEntry: 'entry:get',
  saveEntry: 'entry:save',
  setArt: 'entry:set-art',
  pickImage: 'entry:pick-image',
  pickRoms: 'system:pick-roms',
  addRoms: 'system:add-roms',
  getDeletePlan: 'entry:delete-plan',
  deleteEntry: 'entry:delete',
  getHealth: 'system:health',
  transferProgress: 'transfer:progress'
} as const

export interface OpenCardResult {
  info: CardInfo
  systems: SystemInfo[]
}

export interface OpenSystemResult {
  index: GameIndexItem[]
  convention: MediaConvention
  withArtCount: number
}

export interface AddRomsResult {
  added: string[]
  skipped: string[]
  save: SaveResult | null
}

export interface DeleteResult {
  deleted: string[]
  failed: string[]
  save: SaveResult
}

/** The API surface exposed on `window.api` by the preload script. */
export interface CardApi {
  detectCards(): Promise<CardInfo[]>
  pickFolder(): Promise<string | null>
  openCard(rootPath: string): Promise<OpenCardResult>
  getRecents(): Promise<string[]>

  openSystem(system: string): Promise<OpenSystemResult>
  getEntry(system: string, entryId: string): Promise<GameEntry | null>
  saveEntry(system: string, entryId: string, edits: Record<string, string>): Promise<SaveResult>

  pickImage(): Promise<string | null>
  setArt(system: string, entryId: string, sourcePath: string): Promise<{ imagePath: string; save: SaveResult }>

  pickRoms(system: string): Promise<string[]>
  addRoms(system: string, sources: string[], group: string): Promise<AddRomsResult>

  getDeletePlan(system: string, entryId: string): Promise<DeletePlan>
  deleteEntry(system: string, entryId: string): Promise<DeleteResult>

  getHealth(system: string): Promise<HealthReport>

  /** Subscribe to copy/delete progress. Returns an unsubscribe function. */
  onTransferProgress(handler: (progress: TransferProgress) => void): () => void
}

import type { CardApi } from '../shared/ipc'

declare global {
  interface Window {
    api: CardApi
  }
}

export {}

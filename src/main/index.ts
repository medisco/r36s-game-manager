/**
 * Application entry point.
 *
 * Also home to the `card://` protocol, which is how box art reaches the renderer.
 * `file://` is unavailable to an isolated renderer, and reading thousands of images
 * through IPC as base64 would be both slow and memory-hungry. A custom protocol lets
 * the browser stream them normally while main stays in control of what is readable.
 */

import { join, relative, isAbsolute, sep } from 'node:path'
import { BrowserWindow, app, net, protocol, shell } from 'electron'
import { pathToFileURL } from 'node:url'
import { CARD_SCHEME } from '@shared/card-url'
import { registerIpcHandlers } from './ipc'
import { currentCard, resolveMedia } from './session'

protocol.registerSchemesAsPrivileged([
  {
    scheme: CARD_SCHEME,
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, bypassCSP: false }
  }
])

/**
 * Confirm a resolved path really sits inside the open card.
 *
 * The renderer supplies the system and relative path, so a crafted value like
 * `../../../etc/passwd` must not escape. Comparing the resolved path against the card
 * root catches traversal regardless of how it was spelled.
 */
function isInsideCard(absolutePath: string): boolean {
  const card = currentCard()
  if (!card) return false

  const rel = relative(card.rootPath, absolutePath)
  return rel !== '' && !rel.startsWith(`..${sep}`) && rel !== '..' && !isAbsolute(rel)
}

function registerCardProtocol(): void {
  protocol.handle(CARD_SCHEME, async (request) => {
    let url: URL
    try {
      url = new URL(request.url)
    } catch {
      return new Response('Bad request', { status: 400 })
    }

    // card://img/<system>/<relPath>
    const segments = url.pathname.split('/').filter((s) => s.length > 0)
    if (url.hostname !== 'img' || segments.length < 2) {
      return new Response('Not found', { status: 404 })
    }

    const system = decodeURIComponent(segments[0]!)
    const relPath = decodeURIComponent(segments.slice(1).join('/'))

    let absolute: string
    try {
      absolute = resolveMedia(system, relPath)
    } catch {
      return new Response('No card open', { status: 404 })
    }

    if (!isInsideCard(absolute)) {
      return new Response('Forbidden', { status: 403 })
    }

    try {
      return await net.fetch(pathToFileURL(absolute).toString())
    } catch {
      return new Response('Not found', { status: 404 })
    }
  })
}

function createWindow(): void {
  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#0b0e14',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  window.on('ready-to-show', () => window.show())

  // External links open in the user's browser, never inside the app.
  window.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    void window.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

void app.whenReady().then(() => {
  registerCardProtocol()
  registerIpcHandlers()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

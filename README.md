# R36S Game Manager

A cross-platform desktop app for managing the ROMS partition of an R36S (or any
EmulationStation) SD card: browse systems, edit game metadata, manage box art, add and
delete ROMs, and see what the gamelist claims versus what is actually on the card.

Built with Electron, React, TypeScript and Vite.

![R36S Game Manager showing the Nintendo DS library with the console preview pane open](screenshot.png)

Above: the console preview for a Nintendo DS game, alongside the library list. Green
dots mark entries whose box art resolves to a real file; red strikethrough marks
entries whose ROM is listed in `gamelist.xml` but missing from the card.

## Quick start

```bash
npm install
npm run dev      # launch against a detected card
npm test         # 239 tests
npm run typecheck
```

The card is found automatically. Detection scores every mounted volume by how many of
its child directories name a known EmulationStation system, so it works whether the
card is `E:\` on Windows, `/Volumes/ROMS` on macOS, or `/media/you/ROMS` on Linux — no
path is hardcoded. A manual folder picker covers unusual mounts.

## The one guarantee that matters

**A gamelist parsed and written back without edits produces the original bytes,
exactly. An edit changes only the field you edited.**

This is not incidental. Gamelists on a real card are written by many different tools
that agree on almost nothing:

| System | What makes it awkward |
|---|---|
| `psx` | UTF-8 BOM, CRLF endings, two-space indent, `standalone="yes"` — alone among 24 |
| `psp` | A Chinese EmulationStation fork storing titles in `zh_CN`/`zh_TW`/`ko_KR`/`en_US` and launcher keys in `gameid`/`class_type`/`timer` |
| `snes` | `<scrap name="HfsDB" date="…"/>` — a self-closing element carrying attributes |
| `megadrive` | 99 bare `<game>` elements mixed with 796 of the form `<game id="394" source="ScreenScraper.fr">` |
| `mame` | 5.3 MB, 1,888 entries |
| `gba` | `<folder>` entries and ROM paths nested in groups like `./# Japan #/…` |

A parser that read these into a typed model and re-serialized would quietly destroy
most of it. So entries are kept as **raw source slices**, and an edit rewrites only
the span of the field that changed. Untouched entries are copied byte for byte, which
makes the guarantee true by construction rather than by carefully reimplementing every
writer's formatting quirks.

The 24 gamelists in `test/fixtures/gamelists/` are unmodified copies from a real card
and are committed with `-text` in `.gitattributes` so git cannot normalise `psx`'s CRLF
and invalidate the tests.

## Safety model

- **Backup before the first write.** Each system's `gamelist.xml` is copied to
  `<system>/.gamemanager-backups/gamelist-<timestamp>.xml` before the session's first
  save. One per session, not per save — the point is to preserve the state the card
  arrived in. The last 10 are kept.
- **Atomic writes.** Saves go to a temp file in the same directory and are renamed
  into place, so an interrupted write cannot leave a truncated gamelist.
- **Nothing is overwritten silently.** Adding a ROM that already exists skips it.
  Deleting shows the exact file list and byte total first, and never removes media
  another entry still references.
- **The card is re-read after every write**, so the UI reflects bytes on disk rather
  than what the app intended to write.

## Architecture

```
src/
  shared/          types, IPC contract, card:// URL builder — compiled into both bundles
  main/
    card/          catalog (~95 systems), detection, scanning
    gamelist/      xml-scan, fingerprint, parse, serialize, media conventions
    fs/            atomic writes, backups, streaming transfers
    session.ts     the only path that mutates a card
    ipc.ts         argument validation and delegation
  preload/         contextBridge — the complete list of what the renderer may do
  renderer/        React UI
```

The renderer never touches Node. `contextIsolation` is on, `nodeIntegration` off, and
box art is served over a custom `card://` protocol with a traversal guard confining
reads to the open card — `file://` is unavailable to an isolated renderer and shipping
thousands of images through IPC as base64 would be slow and memory-hungry.

## Media conventions

Where art lives differs per system, so the app infers it from existing `<image>`
values rather than guessing:

| System | Art directory |
|---|---|
| `psx` | `images/` |
| `gba`, `snes` | `downloaded_images/` |
| `megadrive` | `media/images/` |

New art follows whatever that system already does, mirroring the ROM's folder group —
a ROM at `./# Japan #/Acrobat Kid (Japan).zip` gets art at
`./downloaded_images/# Japan #/Acrobat Kid (Japan).png`.

## Testing

```bash
npm test
```

239 tests. The round-trip suite runs against all 24 real fixtures and needs no card
attached. `test/integration/real-card.test.ts` additionally exercises detection and
scanning against a physically attached card, and **skips automatically** when none is
present. Point it elsewhere with `R36S_CARD=/Volumes/ROMS npm test`.

All integration tests are read-only with respect to the card; write-path tests operate
on throwaway copies in a temp directory.

## Packaging

```bash
npm run package:win     # NSIS installer
npm run package:mac     # dmg (must run on macOS)
npm run package:linux   # AppImage
```

**Windows note.** `package:win` may fail while extracting electron-builder's code
signing bundle:

```
ERROR: Cannot create symbolic link : ... darwin/10.12/lib/libcrypto.dylib
```

That archive contains macOS symlinks, and Windows refuses to create symlinks without
elevation. Two fixes:

- Enable **Developer Mode** (Settings → System → For developers), which grants symlink
  privilege. This is the proper fix and lets `package:win` work as written.
- Or run `npm run package:win:nosign`, which skips signing and executable resource
  editing. The installer is produced either way; the unsigned variant leaves default
  Electron metadata on the `.exe`.

Neither affects the app's behaviour — the build itself (`npm run build`) is unaffected.

## Scope

This is the manager. The console preview pane currently shows a generic
EmulationStation layout at the R36S's 640×480 — enough to judge whether a name fits and
whether art is the right shape, but not theme-accurate.

Rendering the themes actually installed on the card (EmulationStation formatVersion 4
and 7, with `<variables>`, `<subset>` colorsets, `<include>` chains and conditional
`<path>` fallbacks) is a separate, comparably large piece of work. `PreviewPane.tsx` is
the seam it drops into.

The app never creates or deletes system directories — the console also needs the system
declared in `es_systems.cfg` on the card's ext4 Linux partition, which Windows cannot
mount.

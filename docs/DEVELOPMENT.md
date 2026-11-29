# Developing Marq

Build, test and architecture notes. For what Marq is and how to install it, see the [README](../README.md).

## Commands

```sh
npm install
npm run tauri dev        # run the app
npm test                 # unit + fidelity tests
FIDELITY_CORPUS=~/notes npm test   # also round-trip/edit every .md in a folder
npm run test:e2e         # end-to-end: editing, menus, saving, prompts (headless Chromium)
npm run typecheck
CI=true npm run tauri build -- --bundles app,dmg   # release .app + .dmg
```

### Web viewer

The same editor in a plain browser, as a static site, live at [marq.lol](https://marq.lol). Open a file
by dropping it, picking it, pasting Markdown, or with `?url=<https link>`
(GitHub `blob` and gist links are turned into raw URLs; the host must allow
CORS). Chromium saves back to the opened file (File System Access API); other
browsers download the `.md`. Files never leave the browser.

```sh
npm run dev:web          # http://localhost:1431/
npm run build:web        # → dist-web/ (relative paths; host anywhere)
npm run preview:web
scripts/deploy-web.sh    # publish to marq.lol (see deploy/compute/README.md)
```

Shortcuts: ⌘/Ctrl+S save, ⇧⌘/Ctrl+S save as, ⌘/Ctrl+O open, ⌘/Ctrl+/ source mode.
Web e2e tests live in `test/web` (projects `web-chromium`, `web-webkit`).

Browser harness (real frontend against Tauri's IPC mocks, in-memory files):
`npm run dev`, then open `http://localhost:1420/test/harness/?file=/corpus/kitchen-sink.md`.
Add `&platform=windows` to emulate the Windows webview (asset URLs, `C:\` save paths).

## Windows

Installers: NSIS `-setup.exe` (per-user, no admin prompt) and MSI (per-machine,
for managed deployment). Both register `.md`/`.markdown`/`.mdown`/`.mkd`. WebView2
is preinstalled on Windows 11 and current Windows 10; on machines without it the
installer silently downloads the bootstrapper.

On Windows (needs [Rust, VS Build Tools, WebView2](https://v2.tauri.app/start/prerequisites/)):

```powershell
npm ci
npm test; npm run test:e2e; cd src-tauri; cargo test; cd ..
$env:CI="true"; npx tauri build --bundles nsis,msi   # src-tauri/target/release/bundle/{nsis,msi}
```

Cross-build the NSIS installer from macOS (experimental in Tauri; MSI needs Windows):

```sh
rustup target add x86_64-pc-windows-msvc
cargo install --locked cargo-xwin
brew install nsis llvm lld
PATH="$(brew --prefix llvm)/bin:$(brew --prefix lld)/bin:$PATH" CI=true \
  npx tauri build --runner cargo-xwin --target x86_64-pc-windows-msvc --bundles nsis
# → src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis/Marq_<version>_x64-setup.exe
```

The cross-built installer is unsigned; SmartScreen will warn until it is code-signed.

## App icon

| File | Use |
|---|---|
| `design/icon.svg` | Master: full-bleed 1024 square (paper background, ink serif M, `#ffd000` highlighter stroke). For platforms that mask icons themselves (iOS, Android adaptive). |
| `design/icon-rounded.svg` | Same mark with the tile and shadow drawn in, on Apple's 1024 grid (824 tile, 100 margin). macOS and Windows don't mask app icons, so the desktop app, the README and the favicon use this one. |
| `web/public/favicon.svg` | Favicon: the mark in a rounded paper tile. |
| `src/web/icons.ts` (`logo`) | Web header and footer mark: the glyph without a tile, in `currentColor`, with the stroke in `--color-mark-solid`. |

After changing the icon, regenerate the app's icon set. `tauri icon` also writes
`android/` and `ios/` folders; copy over only the files the repo tracks:

```sh
npx tauri icon design/icon-rounded.svg -o .derived/icons
for f in $(git ls-files src-tauri/icons | xargs -n1 basename); do cp .derived/icons/$f src-tauri/icons/$f; done
```

Keep the four copies of the mark in step when you change one.

## Releasing

1. Bump the version in `package.json`, `package-lock.json` (both top-level
   entries), `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`, then run
   `cargo update -p marq --offline` in `src-tauri/` to update `Cargo.lock`.
2. Run the checks: `npm run typecheck && npm test && npm run test:e2e`.
3. Build both installers on the Mac (Apple-silicon `.dmg` plus the cross-built
   Windows `-setup.exe`; see [Windows](#windows) for the cross-build tools):

   ```sh
   CI=true npx tauri build --bundles app,dmg
   PATH="$(brew --prefix llvm)/bin:$(brew --prefix lld)/bin:$PATH" CI=true \
     npx tauri build --runner cargo-xwin --target x86_64-pc-windows-msvc --bundles nsis
   ```

4. Open the built `.app` once to check that it launches.
5. Write `SHA256SUMS.txt` with `shasum -a 256` for both files, then publish the
   release on the merged commit:

   ```sh
   gh release create v<version> --target <commit> --title "Marq <version>" --notes-file notes.md \
     src-tauri/target/release/bundle/dmg/Marq_<version>_aarch64.dmg \
     src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis/Marq_<version>_x64-setup.exe \
     SHA256SUMS.txt
   ```

6. Deploy the web version: `scripts/deploy-web.sh`.

The README links to `releases/latest`, so it never needs a version bump.

Releases aren't signed by Apple or Microsoft, so users see a warning the first
time they open Marq; the README explains how to get past it. Known issue: the
macOS bundle is only linker-signed (ad hoc). The app runs, but
`codesign --verify` reports "code has no resources but signature indicates they
must be present". A downloaded copy may then be reported as "damaged" rather
than offering *Open Anyway*. Ad-hoc signing the whole bundle
(`"signingIdentity": "-"` under `bundle.macOS` in `tauri.conf.json`) should fix
this; it hasn't been done or tested yet.

## README screenshots

The screenshots, GIFs and the MP4 in `docs/media/` were captured with Playwright
from the web build (`npm run dev:web`, the "Try it with a sample" document),
plus one window capture of the native macOS app. GIFs are 960 px wide at 12 fps
(ffmpeg palette), and PNGs are resized to 1600 px wide. Retake them when the UI
changes noticeably.

## Architecture

| Layer | Path | Role |
|---|---|---|
| Fidelity core | `src/core/` | Preserving serializer (`fidelity.ts`), style detection, text-file conventions, Milkdown assembly |
| Editor surfaces | `src/editor/` | WYSIWYG (Milkdown + syntax reveal, task toggle, image view) and source (CodeMirror), behind one `DocumentEditor` contract |
| App | `src/app/` | Per-window document session (open/save/dirty/mode), paths, preferences |
| Platform | `src/platform/host.ts` | The only module that talks to Tauri; `webHost.ts` implements the same `Host` for browsers |
| Web viewer | `src/web/`, `web/` | Browser entry: landing page, open (drop/picker/paste/URL), save or download |
| Styles | `src/ui/` | Design tokens (`tokens.css`), chrome, document typography |
| Native shell | `src-tauri/` | Windows, native menus, atomic file writes, Open Recent, file associations |

### How fidelity works

On load the source is split into top-level block segments (mdast positions).
Each segment gets a canonical key — the serializer's output for that block.
On save, current blocks are aligned to original segments by key (LCS); matched
blocks emit their original text, unmatched runs are serialized. The result is
reparsed and verified; if splicing would change structure (e.g. adjacent lists
merging), the neighbours of each edit are regenerated too, and as a last resort
the whole document is serialized. Saving never alters document structure.

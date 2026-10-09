# Marq

A fluid, Typora-style WYSIWYG Markdown editor for macOS and Windows, built on
Tauri 2 and Milkdown (ProseMirror).

**Core promise: Marq never reformats your file.** Blocks you did not edit are
written back byte-for-byte; only edited blocks are regenerated, in your
document's own style (bullet, emphasis and fence markers are detected).
Line endings, BOM and front matter are preserved.

## Develop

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

The same editor in a plain browser, as a static site (for marq.sh). Open a file
by dropping it, picking it, pasting Markdown, or with `?url=<https link>`
(GitHub `blob` and gist links are turned into raw URLs; the host must allow
CORS). Chromium saves back to the opened file (File System Access API); other
browsers download the `.md`. Files never leave the browser.

```sh
npm run dev:web          # http://localhost:1431/
npm run build:web        # → dist-web/ (relative paths; host anywhere)
npm run preview:web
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

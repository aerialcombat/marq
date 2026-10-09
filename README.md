# Folio

A fluid, Typora-style WYSIWYG Markdown editor for macOS and Windows, built on
Tauri 2 and Milkdown (ProseMirror).

**Core promise: Folio never reformats your file.** Blocks you did not edit are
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

Browser harness (real frontend against Tauri's IPC mocks, in-memory files):
`npm run dev`, then open `http://localhost:1420/test/harness/?file=/corpus/kitchen-sink.md`.

## Architecture

| Layer | Path | Role |
|---|---|---|
| Fidelity core | `src/core/` | Preserving serializer (`fidelity.ts`), style detection, text-file conventions, Milkdown assembly |
| Editor surfaces | `src/editor/` | WYSIWYG (Milkdown + syntax reveal, task toggle, image view) and source (CodeMirror), behind one `DocumentEditor` contract |
| App | `src/app/` | Per-window document session (open/save/dirty/mode), paths, preferences |
| Platform | `src/platform/host.ts` | The only module that talks to Tauri |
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

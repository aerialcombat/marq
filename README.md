<div align="center">

<img src="design/icon-rounded.svg" width="96" alt="Marq icon">

# Marq

**Markdown, beautifully marked up.**

A calm, distraction-free Markdown editor for Mac and Windows.<br>
Write and see your formatting at the same time. No split preview, no clutter.

**English** · [简体中文](README.zh-CN.md) · [日本語](README.ja.md) · [한국어](README.ko.md)

[**Try it in your browser**](https://marq.lol) · [**Download for Mac**](https://github.com/aerialcombat/marq/releases/latest) · [**Download for Windows**](https://github.com/aerialcombat/marq/releases/latest)

<img src="docs/media/typing.gif" width="820" alt="Typing Markdown in Marq: a heading, bold and italic text, a checklist and a quote appear formatted as you type">

</div>

## Why Marq?

Most Markdown editors make you pick between a raw text pane and a preview. Marq gives you one page: you type Markdown and it looks like a finished document straight away.

And Marq **never rewrites your file behind your back**. Many editors tidy up a whole file when they save it: they swap `*` for `-`, re-wrap lines, change spacing. Marq only changes the lines you actually edited. Everything else is saved exactly as it was, so your notes stay clean in Git, Obsidian, GitHub or wherever else you keep them.

## What you can do

- ✍️ **Write and see the result as you type.** Headings, **bold**, *italic*, lists and quotes turn into formatting the moment you type them.
- 👀 **Peek at the Markdown when you need it.** Click into any formatting to see its `**markers**`, or press <kbd>⌘</kbd> <kbd>/</kbd> (<kbd>Ctrl</kbd> <kbd>/</kbd> on Windows) for the plain text.
- ✅ **Checklists, tables and callouts.** Tick off tasks, build tables, and add tip, note and warning boxes.
- ➗ **Math, code and diagrams.** Formulas, highlighted code, and Mermaid diagrams drawn as you write.
- 🖼️ **Images that just work.** Paste or drag an image in. Marq saves it in an `assets` folder next to your document.
- 🌗 **Light and dark.** Marq follows your system theme, or you can choose one.
- 📄 **Your files stay plain text.** No account, no cloud, no lock-in. Marq opens `.md` files, and you can open them in any other app too.

## Take a look

<p align="center"><img src="docs/media/mac-app.png" width="560" alt="The Marq app on a Mac, in the dark theme, showing a welcome document"><br><sub>The Mac app</sub></p>

<table>
  <tr>
    <td width="50%"><img src="docs/media/editor-light.png" alt="A document in Marq's light theme with a heading, a tip box, a checklist and a table"></td>
    <td width="50%"><img src="docs/media/editor-dark.png" alt="The same document in Marq's dark theme"></td>
  </tr>
  <tr>
    <td align="center">Light</td>
    <td align="center">Dark</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/media/editor-lower-light.png" alt="Math, a highlighted code block and a Mermaid diagram rendered in Marq"></td>
    <td width="50%"><img src="docs/media/source-light.png" alt="Source mode showing the plain Markdown behind the document"></td>
  </tr>
  <tr>
    <td align="center">Math, code and diagrams</td>
    <td align="center">Plain-text view (<kbd>⌘</kbd> <kbd>/</kbd>)</td>
  </tr>
</table>

<div align="center">
<img src="docs/media/source-and-theme.gif" width="820" alt="Clicking into bold text shows its markers, ⌘/ switches to plain text and back, and the theme switches to dark">
<br>
<sub>Click into formatting to see its markers, switch to plain text and back, then change the theme. <a href="docs/media/tour.mp4">Watch the full video (MP4)</a>.</sub>
</div>

## Try it online

Open [**marq.lol**](https://marq.lol) to use Marq in your browser, with nothing to install. Drop in a `.md` file, paste Markdown, or paste a link to a file on GitHub. Your files stay on your computer and are never uploaded. In Chrome and Edge, saving writes straight back to the file you opened; other browsers download a copy.

## Download

Get the latest version from the [**Releases page**](https://github.com/aerialcombat/marq/releases/latest).

| | File | Notes |
|---|---|---|
| **Mac** (Apple silicon: M1 and newer) | `Marq_…_aarch64.dmg` | Open the `.dmg` and drag Marq into Applications. |
| **Windows 10 / 11** | `Marq_…_x64-setup.exe` | Run the installer. No admin rights needed. |

> [!NOTE]
> Marq is an early release and the downloads aren't signed by Apple or Microsoft yet, so you will see a warning the first time you open it.
>
> - **Mac:** If macOS says Marq can't be opened, go to **System Settings → Privacy & Security**, scroll down and click **Open Anyway**.
> - **Windows:** If SmartScreen appears, click **More info → Run anyway**.

After you install it, Marq can open `.md` files straight from Finder or File Explorer.

## Keyboard shortcuts

| Action | Mac | Windows |
|---|---|---|
| Bold / italic | <kbd>⌘</kbd> <kbd>B</kbd> / <kbd>⌘</kbd> <kbd>I</kbd> | <kbd>Ctrl</kbd> <kbd>B</kbd> / <kbd>Ctrl</kbd> <kbd>I</kbd> |
| Insert a block (heading, table, callout…) | type <kbd>/</kbd> on an empty line | type <kbd>/</kbd> on an empty line |
| Show plain text | <kbd>⌘</kbd> <kbd>/</kbd> | <kbd>Ctrl</kbd> <kbd>/</kbd> |
| Open | <kbd>⌘</kbd> <kbd>O</kbd> | <kbd>Ctrl</kbd> <kbd>O</kbd> |
| Save / Save as | <kbd>⌘</kbd> <kbd>S</kbd> / <kbd>⇧</kbd> <kbd>⌘</kbd> <kbd>S</kbd> | <kbd>Ctrl</kbd> <kbd>S</kbd> / <kbd>Shift</kbd> <kbd>Ctrl</kbd> <kbd>S</kbd> |

## For developers

Marq is built with [Tauri](https://tauri.app) and [Milkdown](https://milkdown.dev). There is also a browser version that runs as a static site. Build steps, tests and architecture notes are in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

Found a bug or have an idea? [Open an issue](https://github.com/aerialcombat/marq/issues).

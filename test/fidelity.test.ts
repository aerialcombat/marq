// @vitest-environment happy-dom
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, test } from 'vitest'
import { createBaseline, serializePreserving } from '../src/core/fidelity'
import { type MarkdownEditor, createMarkdownEditor } from '../src/core/markdownEditor'
import { decodeTextFile, encodeTextFile } from '../src/core/textFile'

const corpusDir = join(__dirname, 'corpus')
const corpus = readdirSync(corpusDir).map((f) => [f, readFileSync(join(corpusDir, f), 'utf8')] as const)

// Optional: FIDELITY_CORPUS=/path/to/markdown/dir npm test
const extraTimeout = 120_000
const extraDir = process.env.FIDELITY_CORPUS
const extra = extraDir
  ? readdirSync(extraDir)
      .filter((f) => f.endsWith('.md'))
      .map((f) => [f, readFileSync(join(extraDir, f), 'utf8')] as const)
  : []

let open: MarkdownEditor[] = []
afterEach(async () => {
  await Promise.all(open.map((e) => e.destroy()))
  open = []
})

async function load(markdown: string) {
  const root = document.createElement('div')
  document.body.appendChild(root)
  const editor = await createMarkdownEditor({ root, markdown })
  open.push(editor)
  return editor
}

/** Insert text at the end of the n-th top-level textblock containing `needle`. */
function appendToBlock(editor: MarkdownEditor, needle: string, text: string) {
  const { state } = editor.view
  let pos = -1
  state.doc.descendants((node, p) => {
    if (pos === -1 && node.isTextblock && node.textContent.includes(needle)) {
      pos = p + node.nodeSize - 1
      return false
    }
    return pos === -1
  })
  expect(pos, `block containing "${needle}"`).toBeGreaterThan(-1)
  editor.view.dispatch(state.tr.insertText(text, pos))
}

describe('unchanged documents round-trip byte-for-byte', () => {
  test.each([...corpus, ...extra])('%s', async (_name, raw) => {
    const source = decodeTextFile(raw).body
    const editor = await load(source)
    // Bypass the not-dirty fast path to exercise block matching.
    expect(serializePreserving(editor.codec, editor.view.state.doc, createBaseline(editor.codec, source))).toBe(
      source
    )
  }, extraTimeout)
})

describe('editing one block leaves every other byte intact', () => {
  const sink = corpus.find(([f]) => f === 'kitchen-sink.md')![1]

  test('edit a paragraph', async () => {
    const editor = await load(sink)
    appendToBlock(editor, 'A blockquote', ' EDITED')
    const out = editor.getMarkdown()
    expect(out).toBe(sink.replace('> A blockquote\n> spanning lines.', '> A blockquote\n> spanning lines. EDITED'))
  })

  test('edit a list item regenerates only that list, in the document style', async () => {
    const editor = await load(sink)
    appendToBlock(editor, 'second item', '!')
    const out = editor.getMarkdown()
    const [before, after] = sink.split(/\* star bullet[\s\S]*?child\n/)
    expect(out.startsWith(before!)).toBe(true)
    expect(out.endsWith(after!)).toBe(true)
    expect(out).toContain('second item!')
  })

  test('reference definitions survive edits elsewhere', async () => {
    const editor = await load(sink)
    appendToBlock(editor, 'An intro paragraph', ' X')
    const out = editor.getMarkdown()
    expect(out).toContain('A [reference link][ref] and')
    expect(out).toContain('[ref]: https://example.com  "Title"')
  })

  test('deleting a block keeps neighbours verbatim', async () => {
    const editor = await load(sink)
    const { state } = editor.view
    let from = -1
    let to = -1
    state.doc.forEach((node, offset) => {
      if (node.type.name === 'blockquote') {
        from = offset
        to = offset + node.nodeSize
      }
    })
    editor.view.dispatch(state.tr.delete(from, to))
    const out = editor.getMarkdown()
    expect(out).toBe(sink.replace('> A blockquote\n> spanning lines.\n\n', ''))
  })

  test('output reparses to the same document', async () => {
    const editor = await load(sink)
    appendToBlock(editor, 'second item', ' changed')
    appendToBlock(editor, 'Last paragraph', ' changed')
    // Compare via the serializer: view-only attrs (heading ids) are not content.
    const { codec } = editor
    expect(codec.serialize(codec.parse(editor.getMarkdown()))).toBe(codec.serialize(editor.view.state.doc))
  })
})

describe.runIf(extra.length > 0)('editing real documents', () => {
  test.each(extra)('%s', async (_name, raw) => {
    const source = decodeTextFile(raw).body
    const editor = await load(source)
    const { state } = editor.view
    let target = -1
    state.doc.descendants((node, pos) => {
      if (target === -1 && node.type.name === 'paragraph' && node.textContent.length > 0) target = pos + node.nodeSize - 1
      return target === -1
    })
    if (target === -1) return
    editor.view.dispatch(state.tr.insertText(' ZQX', target))
    const out = editor.getMarkdown()
    const { codec } = editor
    expect(codec.serialize(codec.parse(out))).toBe(codec.serialize(editor.view.state.doc))
    // Everything outside the edited paragraph's block should survive: measure
    // the common prefix + suffix with the source.
    let pre = 0
    while (pre < out.length && out[pre] === source[pre]) pre++
    let suf = 0
    while (suf < out.length - pre && out[out.length - 1 - suf] === source[source.length - 1 - suf]) suf++
    const changed = source.length - pre - suf
    expect(changed, `bytes rewritten of ${source.length}`).toBeLessThan(Math.max(400, source.length * 0.2))
  }, extraTimeout)
})

describe('structure is never altered by splicing', () => {
  test('a regenerated list next to a preserved list with the same bullet does not merge', async () => {
    const source = '* one\n* two\n\n- [ ] task\n- [x] done\n'
    const editor = await load(source)
    appendToBlock(editor, 'two', '!')
    const { codec } = editor
    const out = editor.getMarkdown()
    expect(codec.serialize(codec.parse(out))).toBe(codec.serialize(editor.view.state.doc))
    expect(editor.view.state.doc.childCount).toBe(2)
    expect(codec.parse(out).childCount).toBe(2)
  })
})

describe('dirty tracking', () => {
  test('edit then undo-equivalent is clean; markSaved resets', async () => {
    const editor = await load('# Hi\n\ntext\n')
    expect(editor.isDirty()).toBe(false)
    appendToBlock(editor, 'text', '!')
    expect(editor.isDirty()).toBe(true)
    const saved = editor.getMarkdown()
    expect(saved).toBe('# Hi\n\ntext!\n')
    editor.markSaved(saved)
    expect(editor.isDirty()).toBe(false)
    expect(editor.getMarkdown()).toBe(saved)
  })

  test('new empty document', async () => {
    const editor = await load('')
    expect(editor.getMarkdown()).toBe('')
    appendToBlock(editor, '', 'Hello')
    expect(editor.getMarkdown()).toBe('Hello\n')
  })
})

describe('text file conventions', () => {
  test.each([
    ['crlf + bom', '﻿# T\r\n\r\nbody\r\n'],
    ['front matter', '---\ntitle: x\ntags: [a, b]\n---\n# Body\n'],
    ['toml front matter', '+++\ntitle = "x"\n+++\n\ntext\n'],
    ['plain', 'text'],
  ])('%s', (_name, raw) => {
    const file = decodeTextFile(raw)
    expect(file.body.includes('\r')).toBe(false)
    expect(encodeTextFile(file)).toBe(raw)
  })
})

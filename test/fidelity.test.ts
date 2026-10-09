// @vitest-environment happy-dom
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { TextSelection } from '@milkdown/kit/prose/state'
import { afterEach, describe, expect, test } from 'vitest'
import { createBaseline, serializePreserving } from '../src/core/fidelity'
import { type MarkdownEditor, createMarkdownEditor } from '../src/core/markdownEditor'
import { decodeTextFile, encodeTextFile } from '../src/core/textFile'

const corpusDir = join(__dirname, 'corpus')
const corpus = readdirSync(corpusDir).map((f) => [f, readFileSync(join(corpusDir, f), 'utf8')] as const)

// Optional: FIDELITY_CORPUS=/path/to/markdown/dir npm test
const extraTimeout = 120_000
const extraDir = process.env.FIDELITY_CORPUS
let extra = extraDir
  ? readdirSync(extraDir)
      .filter((f) => f.endsWith('.md'))
      .map((f) => [f, readFileSync(join(extraDir, f), 'utf8')] as const)
  : []
// Multi-megabyte documents exhaust the test worker; large-file performance is
// tracked separately. Report what is skipped so it is never silent.
const LARGE = 1_000_000
const largeFiles = extra.filter(([, text]) => text.length > LARGE).map(([f]) => f)
if (largeFiles.length) console.warn(`FIDELITY_CORPUS: skipping files over 1 MB: ${largeFiles.join(', ')}`)
extra = extra.filter(([, text]) => text.length <= LARGE)

let open: MarkdownEditor[] = []
afterEach(async () => {
  await Promise.all(open.map((e) => e.destroy()))
  open = []
  document.body.replaceChildren()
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

// The editor must show everything the file contains: count content nodes in
// the Markdown syntax tree and in the editor document.
function contentCounts(editor: MarkdownEditor, source: string) {
  const inTree = { image: 0, code: 0, table: 0 }
  const walk = (n: { type: string; children?: unknown[] }) => {
    // Display math is an editor code block (language LaTeX).
    const type = n.type === 'math' ? 'code' : n.type
    if (type in inTree) inTree[type as keyof typeof inTree]++
    n.children?.forEach((c) => walk(c as typeof n))
  }
  walk(editor.codec.parseMdast(source))
  const inEditor = { image: 0, code: 0, table: 0 }
  editor.view.state.doc.descendants((node) => {
    const key = ({ image: 'image', code_block: 'code', table: 'table' } as const)[node.type.name as string]
    if (key) inEditor[key]++
  })
  return { inTree, inEditor }
}

// One editor per document (loading is the expensive part): it must show all
// content, round-trip byte-for-byte, and survive an edit with the rest intact.
describe('every document', () => {
  test.each([...corpus, ...extra])('%s', async (_name, raw) => {
    const source = decodeTextFile(raw).body
    const editor = await load(source)
    const { codec } = editor

    const { inTree, inEditor } = contentCounts(editor, source)
    expect(inEditor, 'editor shows all content').toEqual(inTree)

    // Bypass the not-dirty fast path to exercise block matching.
    expect(serializePreserving(codec, editor.view.state.doc, createBaseline(codec, source))).toBe(source)

    const { state } = editor.view
    let target = -1
    state.doc.descendants((node, pos) => {
      if (target === -1 && node.type.name === 'paragraph' && node.textContent.length > 0) target = pos + node.nodeSize - 1
      return target === -1
    })
    if (target === -1) return
    editor.view.dispatch(state.tr.insertText(' ZQX', target))
    const out = editor.getMarkdown()
    expect(codec.serialize(codec.parse(out)), 'edit keeps structure').toBe(codec.serialize(editor.view.state.doc))
    // Everything outside the edited block should survive.
    let pre = 0
    while (pre < out.length && out[pre] === source[pre]) pre++
    let suf = 0
    while (suf < out.length - pre && out[out.length - 1 - suf] === source[source.length - 1 - suf]) suf++
    expect(source.length - pre - suf, `bytes rewritten of ${source.length}`).toBeLessThan(
      Math.max(400, source.length * 0.2)
    )
  }, extraTimeout)
})

describe('content edge cases', () => {
  test('dollar amounts stay text; real inline math is math', async () => {
    const source = 'Costs $5 and $10 today.\n\nEuler: $e^{i\\pi}=-1$ and $ x $ is not math.\n'
    const editor = await load(source)
    const math: string[] = []
    editor.view.state.doc.descendants((n) => void (n.type.name === 'math_inline' && math.push(n.attrs.value)))
    expect(math).toEqual(['e^{i\\pi}=-1'])
    appendToBlock(editor, 'Euler', '!')
    const out = editor.getMarkdown()
    expect(out.startsWith('Costs $5 and $10 today.\n\n')).toBe(true)
    expect(editor.codec.serialize(editor.codec.parse(out))).toBe(editor.codec.serialize(editor.view.state.doc))
  })

  test('unrepresentable HTML blocks are kept in place', async () => {
    const source = '<div>\n  a\n</div>\n\n<br/>\n\n# H\n\nText.\n'
    const editor = await load(source)
    appendToBlock(editor, 'Text', '!')
    expect(editor.getMarkdown()).toBe(source.replace('Text.', 'Text.!'))
  })

  test('images without a title survive load, edit and save', async () => {
    const editor = await load('Before ![alt text](a.png) after.\n\n![](b.png)\n')
    appendToBlock(editor, 'Before', '!')
    expect(editor.getMarkdown()).toBe('Before ![alt text](a.png) after.!\n\n![](b.png)\n')
  })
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

describe('structure is never altered by splicing', () => {
  test('a regenerated list next to a preserved list with the same bullet does not merge', async () => {
    const source = '* one\n* two\n\n- [ ] task\n- [x] done\n'
    const editor = await load(source)
    appendToBlock(editor, 'two', '!')
    const { codec } = editor
    const out = editor.getMarkdown()
    expect(codec.serialize(codec.parse(out))).toBe(codec.serialize(editor.view.state.doc))
    const lists = (doc: typeof editor.view.state.doc) => {
      let n = 0
      doc.forEach((c) => void (c.type.name.endsWith('list') && n++))
      return n
    }
    expect(lists(editor.view.state.doc)).toBe(2)
    expect(lists(codec.parse(out))).toBe(2)
  })
})

describe('dirty tracking', () => {
  test('clicking into a document that ends in a list is not an edit', async () => {
    const editor = await load('* one\n* two\n')
    const { state } = editor.view
    editor.view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, 3)))
    expect(editor.isDirty()).toBe(false)
    expect(editor.getMarkdown()).toBe('* one\n* two\n')
  })

  test('empty paragraphs do not force a full rewrite', async () => {
    const source = 'Keep   *this*   spacing.\n\nSecond.\n'
    const editor = await load(source)
    const { state } = editor.view
    editor.view.dispatch(state.tr.insert(state.doc.content.size, state.schema.nodes.paragraph!.create()))
    appendToBlock(editor, 'Second', '!')
    expect(editor.getMarkdown()).toBe('Keep   *this*   spacing.\n\nSecond.!\n')
  })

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

describe('callouts (GitHub alerts)', () => {
  const doc =
    [
      '# Alerts',
      '> [!NOTE]\n> Useful information   with spacing.',
      '> [!tip]\n> - one\n> - two',
      '> [!WARNING]  \n> Trailing spaces on the marker.',
      '> [!info]- Obsidian *title*\n> Folded.',
      '> [!CAUTION]',
      '> \\[!NOTE]\n> Escaped: a plain quote.',
      '> [!NOTE] inline text makes it a titled callout',
      '- > [!IMPORTANT]\n  > Nested in a list.',
    ].join('\n\n') + '\n'

  const callouts = (editor: MarkdownEditor) => {
    const out: string[] = []
    editor.view.state.doc.descendants((n) => void (n.type.name === 'callout' && out.push(n.attrs.type)))
    return out
  }

  test('parse as callouts; untouched round-trip is byte-identical', async () => {
    const editor = await load(doc)
    expect(callouts(editor)).toEqual(['NOTE', 'tip', 'WARNING', 'info', 'CAUTION', 'NOTE', 'IMPORTANT'])
    expect(serializePreserving(editor.codec, editor.view.state.doc, createBaseline(editor.codec, doc))).toBe(doc)
  })

  test('editing inside a callout keeps the marker and every other byte', async () => {
    const editor = await load(doc)
    appendToBlock(editor, 'Useful information', ' [x]')
    expect(editor.getMarkdown()).toBe(doc.replace('with spacing.', 'with spacing. \\[x]'))
    appendToBlock(editor, 'Folded', '!')
    expect(editor.getMarkdown()).toContain('> [!info]- Obsidian *title*\n> Folded.!\n')
  })

  test('a regenerated callout reparses to the same document', async () => {
    const editor = await load(doc)
    const { codec } = editor
    const out = codec.serialize(editor.view.state.doc)
    expect(codec.serialize(codec.parse(out))).toBe(out)
    expect(out).toContain('> [!WARNING]\n> Trailing spaces on the marker.')
    expect(out).toContain('> \\[!NOTE]\n> Escaped: a plain quote.')
  })

  test('a new callout serializes to GitHub syntax, never `\\[!`', async () => {
    const editor = await load('Text.\n')
    const { state } = editor.view
    const { callout, paragraph, hr, bullet_list: list, list_item: item } = state.schema.nodes
    const para = (t: string) => paragraph!.create(null, state.schema.text(t))
    const nodes = [
      callout!.create({ type: 'NOTE' }, para('[Brackets] and > quotes')),
      callout!.create({ type: 'WARNING' }, [para('Two'), para('paragraphs')]),
      callout!.create({ type: 'TIP' }, list!.create(null, item!.create(null, para('item')))),
      callout!.create({ type: 'CAUTION' }, hr!.create()),
      callout!.createAndFill({ type: 'IMPORTANT' })!,
    ]
    editor.view.dispatch(state.tr.insert(state.doc.content.size, nodes))
    const out = editor.getMarkdown()
    expect(out).toBe(
      'Text.\n\n' +
        '> [!NOTE]\n> \\[Brackets] and > quotes\n\n' +
        '> [!WARNING]\n> Two\n>\n> paragraphs\n\n' +
        '> [!TIP]\n> - item\n\n' +
        '> [!CAUTION]\n>\n> ---\n\n' +
        '> [!IMPORTANT]\n'
    )
    expect(callouts(await load(out))).toEqual(['NOTE', 'WARNING', 'TIP', 'CAUTION', 'IMPORTANT'])
  })
})

describe('mermaid blocks', () => {
  const source = 'Intro.\n\n~~~mermaid\nflowchart LR\n  A -->  B\n~~~\n\nEnd.\n'

  test('untouched round-trip and edits elsewhere keep the block byte-identical', async () => {
    const editor = await load(source)
    expect(serializePreserving(editor.codec, editor.view.state.doc, createBaseline(editor.codec, source))).toBe(source)
    appendToBlock(editor, 'End', '!')
    expect(editor.getMarkdown()).toBe(source.replace('End.', 'End.!'))
  })

  test('editing the diagram source regenerates only that block, still a mermaid fence', async () => {
    const editor = await load(source)
    appendToBlock(editor, 'flowchart', '\n  B --> C')
    const out = editor.getMarkdown()
    expect(out.startsWith('Intro.\n\n')).toBe(true)
    expect(out.endsWith('\n\nEnd.\n')).toBe(true)
    expect(out).toMatch(/(~~~|```)mermaid\nflowchart LR\n {2}A --> {2}B\n {2}B --> C\n(~~~|```)/)
  })
})

describe('inserted images', () => {
  test('a pasted image saves as a relative link; the rest is untouched', async () => {
    const source = 'Keep   *this*.\n\nShot:\n\n![old](a.png "T")\n'
    const editor = await load(source)
    const { state } = editor.view
    let pos = -1
    state.doc.descendants((n, p) => void (pos === -1 && n.textContent === 'Shot:' && n.isTextblock && (pos = p + n.nodeSize - 1)))
    const image = state.schema.nodes.image!.create({ src: 'assets/image-20261010-153012.png', alt: '', title: '' })
    editor.view.dispatch(state.tr.insert(pos, image))
    expect(editor.getMarkdown()).toBe(source.replace('Shot:', 'Shot:![](assets/image-20261010-153012.png)'))
  })
})

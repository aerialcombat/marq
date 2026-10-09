// Rich blocks that still save as standard Markdown: callouts (GitHub alerts),
// pasted/dropped images, Mermaid diagrams.

import { type Page, expect, test } from '@playwright/test'
import { caretAfter, invoked, menu, openBlank, openDoc, readFile, save } from './harness'

const editor = (page: Page) => page.locator('.ProseMirror')
const typeText = (page: Page, text: string) => page.keyboard.type(text, { delay: 25 })

async function newLineAfter(page: Page, text: string) {
  await caretAfter(page, text)
  await page.keyboard.press('Enter')
}

test.describe('callouts', () => {
  test('render as a callout box with icon and type', async ({ page }) => {
    await openDoc(page, '> [!WARNING]\n> Mind the gap.\n')
    const box = editor(page).locator('.callout')
    await expect(box).toHaveClass(/callout-warning/)
    await expect(box).toHaveAttribute('role', 'note')
    await expect(box.locator('.callout-icon svg')).toBeVisible()
    await expect(box.getByRole('combobox', { name: 'Callout type' })).toHaveValue('warning')
    await expect(box.locator('.callout-body')).toHaveText('Mind the gap.')
  })

  test('slash menu inserts a callout that saves as a GitHub alert', async ({ page }) => {
    await openDoc(page, 'First.\n')
    await newLineAfter(page, 'First.')
    await typeText(page, '/callout')
    const slash = page.locator('.milkdown-slash-menu')
    await expect(slash.getByText('Note callout', { exact: true })).toBeVisible()
    await expect(slash.getByText('Caution callout', { exact: true })).toBeVisible()
    await slash.getByText('Tip callout', { exact: true }).click()
    await typeText(page, 'Use [brackets] freely')
    expect(await save(page)).toBe('First.\n\n> [!TIP]\n> Use \\[brackets] freely\n')
  })

  test('changing the type rewrites only the marker', async ({ page }) => {
    const source = 'Intro   *kept*.\n\n> [!note]\n> Body text.\n'
    await openDoc(page, source)
    await editor(page).getByRole('combobox', { name: 'Callout type' }).selectOption('caution')
    await expect(editor(page).locator('.callout')).toHaveClass(/callout-caution/)
    expect(await save(page)).toBe('Intro   *kept*.\n\n> [!caution]\n> Body text.\n')
  })

  test('can turn back into a plain quote', async ({ page }) => {
    await openDoc(page, '> [!IMPORTANT]\n> Read me.\n')
    await editor(page).getByRole('combobox', { name: 'Callout type' }).selectOption({ label: 'Plain quote' })
    await expect(editor(page).locator('.callout')).toHaveCount(0)
    expect(await save(page)).toBe('> Read me.\n')
  })

  test('typing [!WARNING] at the start of a quote makes a callout', async ({ page }) => {
    await openDoc(page, 'First.\n')
    await newLineAfter(page, 'First.')
    await typeText(page, '> [!WARNING] Careful')
    await expect(editor(page).locator('.callout-warning')).toBeVisible()
    expect(await save(page)).toBe('First.\n\n> [!WARNING]\n> Careful\n')
  })

  test('editing inside keeps the marker unescaped; neighbours stay byte-identical', async ({ page }) => {
    const source = '* a\n* b\n\n> [!info]- Obsidian *title*\n> Body.\n\n> [!NOTE]\n> Untouched   spacing.\n'
    await openDoc(page, source)
    await caretAfter(page, 'Body.')
    await typeText(page, ' More.')
    expect(await save(page)).toBe(source.replace('Body.', 'Body. More.'))
  })
})

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const ASSET = /^assets\/image-\d{8}-\d{6}\.png$/

/** Paste (or drop, at the end of the block containing `target`) an image file like the OS would. */
async function sendImage(page: Page, kind: 'paste' | 'drop', name = 'image.png', target?: string) {
  await page.evaluate(
    ({ kind, name, bytes, target }) => {
      const data = new DataTransfer()
      data.items.add(new File([new Uint8Array(bytes)], name, { type: 'image/png' }))
      const view = document.querySelector('.ProseMirror')!
      if (kind === 'paste') {
        view.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
        return
      }
      const block = [...view.querySelectorAll('p')].find((p) => p.textContent!.includes(target!))!
      const rect = block.getBoundingClientRect()
      view.dispatchEvent(
        new DragEvent('drop', {
          dataTransfer: data,
          clientX: rect.right - 1,
          clientY: rect.top + rect.height / 2,
          bubbles: true,
          cancelable: true,
        })
      )
    },
    { kind, name, bytes: PNG, target }
  )
}

const images = (page: Page) => editor(page).locator('img:not(.ProseMirror-separator)')

test.describe('image paste & drop', () => {
  test('pasting an image saves it to assets/ and inserts a relative link', async ({ page }) => {
    await openDoc(page, 'Look:\n')
    await caretAfter(page, 'Look:')
    await sendImage(page, 'paste')
    await expect(images(page)).toHaveCount(1)
    const [written] = (await invoked(page, 'write_asset')) as { docPath: string; name: string }[]
    expect(written!.docPath).toBe('/docs/test.md')
    expect(written!.name).toMatch(/^image-\d{8}-\d{6}\.png$/)
    const saved = await save(page)
    const src = /^Look:!\[\]\((.+)\)\n$/.exec(saved)?.[1]
    expect(src).toMatch(ASSET)
    expect(await page.evaluate((p) => [...(window.harness.binaries.get(p) ?? [])], `/docs/${src}`)).toEqual(PNG)
    // Displayed through the document's folder.
    expect(await images(page).first().getAttribute('src')).toContain(encodeURIComponent(`/docs/${src}`))
  })

  test('pasting a non-image file pastes its text instead', async ({ page }) => {
    await openDoc(page, 'Look:\n')
    await caretAfter(page, 'Look:')
    await page.evaluate(() => {
      const data = new DataTransfer()
      data.items.add(new File(['%PDF'], 'report.pdf', { type: 'application/pdf' }))
      data.setData('text/plain', 'report.pdf')
      document.querySelector('.ProseMirror')!.dispatchEvent(
        new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
      )
    })
    await expect(editor(page)).toContainText('Look:report.pdf')
    expect(await invoked(page, 'write_asset')).toHaveLength(0)
    expect(await save(page)).toBe('Look:report.pdf\n')
  })

  test('two images in the same second get distinct names', async ({ page }) => {
    await openDoc(page, 'A\n')
    await caretAfter(page, 'A')
    await sendImage(page, 'paste')
    await expect(images(page)).toHaveCount(1)
    await sendImage(page, 'paste')
    await expect(images(page)).toHaveCount(2)
    const srcs = [...(await save(page)).matchAll(/\]\(([^)]+)\)/g)].map((m) => m[1])
    expect(new Set(srcs).size).toBe(2)
  })

  test('dropping a named image file keeps a tidy version of its name', async ({ page }) => {
    await openDoc(page, 'First.\n\nSecond.\n')
    await sendImage(page, 'drop', 'My Cat (1).png', 'First.')
    await expect(images(page)).toHaveCount(1)
    expect(await save(page)).toBe('First.![](assets/My-Cat-1.png)\n\nSecond.\n')
  })

  test('files dropped from the file manager are copied into assets/', async ({ page }) => {
    await openDoc(page, 'Drop here.\n')
    const box = (await editor(page).locator('p').first().boundingBox())!
    const dpr = await page.evaluate(() => window.devicePixelRatio)
    await page.evaluate(
      ({ x, y }) =>
        window.harness.emit('tauri://drag-drop', {
          paths: ['/pics/holiday photo.jpg', '/pics/notes.txt'],
          position: { x, y },
        }),
      { x: (box.x + box.width - 1) * dpr, y: (box.y + box.height / 2) * dpr }
    )
    await expect(images(page)).toHaveCount(1)
    expect(await invoked(page, 'copy_asset')).toEqual([
      { docPath: '/docs/test.md', name: 'holiday-photo.jpg', source: '/pics/holiday photo.jpg' },
    ])
    expect(await save(page)).toBe('Drop here.![](assets/holiday-photo.jpg)\n')
  })

  test('an untitled document asks to be saved first', async ({ page }) => {
    await openBlank(page)
    await page.evaluate(() => (window.harness.dialogAnswer = 'Save…'))
    await editor(page).click()
    await typeText(page, 'Shot:')
    await sendImage(page, 'paste')
    await expect(images(page)).toHaveCount(1)
    const [asked] = (await invoked(page, 'plugin:dialog|message')) as { message: string }[]
    expect(asked!.message).toContain('assets')
    // Saved first (without the image), then the image went next to the new file.
    const [written] = (await invoked(page, 'write_asset')) as { docPath: string }[]
    expect(written!.docPath).toBe('/docs/saved.md')
    await menu(page, 'file.save')
    await expect
      .poll(() => readFile(page, '/docs/saved.md'))
      .toMatch(/^Shot:!\[\]\(assets\/image-\d{8}-\d{6}\.png\)\n$/)
  })

  test('declining to save inserts nothing', async ({ page }) => {
    await openBlank(page)
    await page.evaluate(() => (window.harness.dialogAnswer = 'Cancel'))
    await editor(page).click()
    await typeText(page, 'Shot:')
    await sendImage(page, 'paste')
    await expect.poll(async () => (await invoked(page, 'plugin:dialog|message')).length).toBe(1)
    await expect(editor(page).locator('.image-saving')).toHaveCount(0)
    await expect(images(page)).toHaveCount(0)
    expect(await invoked(page, 'write_asset')).toEqual([])
    expect(await invoked(page, 'write_text_file')).toEqual([])
  })
})

test.describe('mermaid diagrams', () => {
  const FLOW = '```mermaid\nflowchart LR\n  A[Write] --> B[Render]\n```'
  const diagram = (page: Page) => editor(page).locator('.preview svg[id^="marq-mermaid-"]')

  test('mermaid is loaded only when a mermaid block exists', async ({ page }) => {
    const requests: string[] = []
    page.on('request', (r) => requests.push(r.url()))
    await openDoc(page, '# Plain\n\n```js\nlet x\n```\n')
    await page.waitForTimeout(500)
    const mermaidRequests = () => requests.filter((u) => /deps\/mermaid|node_modules\/mermaid/.test(u))
    expect(mermaidRequests()).toEqual([])
    await openDoc(page, `${FLOW}\n`)
    await expect(diagram(page)).toBeVisible({ timeout: 15_000 })
    expect(mermaidRequests().length).toBeGreaterThan(0)
  })

  test('renders a diagram; the source stays editable and unchanged', async ({ page }) => {
    const source = `Intro.\n\n${FLOW}\n`
    await openDoc(page, source)
    await expect(diagram(page)).toBeVisible({ timeout: 15_000 })
    await expect(diagram(page)).toContainText('Render')
    // Source and diagram together; "Hide" collapses the source.
    await expect(editor(page).locator('.milkdown-code-block .cm-content')).toContainText('flowchart LR')
    await caretAfter(page, 'Intro.')
    await typeText(page, '!')
    expect(await save(page)).toBe(source.replace('Intro.', 'Intro.!'))
  })

  test('a syntax error shows a message instead of a diagram', async ({ page }) => {
    await openDoc(page, '```mermaid\nflowchart LR\n  A --> \n```\n')
    await expect(editor(page).locator('.mermaid-error')).toBeVisible({ timeout: 15_000 })
  })

  test('follows the theme', async ({ page }) => {
    await openDoc(page, `${FLOW}\n`)
    await expect(diagram(page)).toBeVisible({ timeout: 15_000 })
    const before = await diagram(page).getAttribute('id')
    await menu(page, 'view.themeDark')
    await expect.poll(() => diagram(page).getAttribute('id')).not.toBe(before)
    expect(await save(page)).toBe(`${FLOW}\n`)
  })

  test('slash menu "Diagram" inserts a mermaid block', async ({ page }) => {
    await openDoc(page, 'First.\n')
    await newLineAfter(page, 'First.')
    await typeText(page, '/diagram')
    await page.locator('.milkdown-slash-menu').getByText('Diagram', { exact: true }).click()
    await expect(diagram(page)).toBeVisible({ timeout: 15_000 })
    expect(await save(page)).toBe('First.\n\n```mermaid\nflowchart TD\n  A[Start] --> B[End]\n```\n')
  })
})

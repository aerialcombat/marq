// The Notion-style editing surface (Crepe) and Typora-style typing behavior,
// checked end to end: what the user does, and what lands in the file.

import { type Page, expect, test } from '@playwright/test'
import { caretAfter, openBlank, openDoc, save, selectText } from './harness'

const editor = (page: Page) => page.locator('.ProseMirror')

/** Type at a (fast) human pace, Enter included ("\n"). Keystrokes under
 *  ~10 ms apart can outrun Crepe's list-item view as it mounts, misplacing
 *  the caret; measured safe at 10 ms+, and no person types that fast. */
const typeText = (page: Page, text: string) => page.keyboard.type(text, { delay: 25 })

/** Start a fresh empty block after the last paragraph. */
async function newLineAfter(page: Page, text: string) {
  await caretAfter(page, text)
  await page.keyboard.press('Enter')
}

test.describe('slash menu', () => {
  test('opens on "/" with block choices', async ({ page }) => {
    await openDoc(page, 'First.\n')
    await newLineAfter(page, 'First.')
    await typeText(page, '/')
    const slash = page.locator('.milkdown-slash-menu')
    await expect(slash).toBeVisible()
    for (const label of ['Text', 'Heading 1', 'Quote', 'Task List', 'Code', 'Table', 'Math', 'Divider']) {
      await expect(slash.getByText(label, { exact: true }).first()).toBeAttached()
    }
    await expect(slash.getByText('Image', { exact: true })).toHaveCount(0)
  })

  test('clicking an item turns the line into that block', async ({ page }) => {
    await openDoc(page, 'First.\n')
    await newLineAfter(page, 'First.')
    await typeText(page, '/')
    await page.locator('.milkdown-slash-menu').getByText('Heading 2', { exact: true }).click()
    await typeText(page, 'Section')
    expect(await save(page)).toBe('First.\n\n## Section\n')
  })

  test('typing filters, Enter picks', async ({ page }) => {
    await openDoc(page, 'First.\n')
    await newLineAfter(page, 'First.')
    await typeText(page, '/quo')
    await expect(page.locator('.milkdown-slash-menu').getByText('Quote', { exact: true })).toBeVisible()
    await page.keyboard.press('Enter')
    await typeText(page, 'Wise words')
    expect(await save(page)).toBe('First.\n\n> Wise words\n')
  })

  test('task list item', async ({ page }) => {
    await openDoc(page, 'First.\n')
    await newLineAfter(page, 'First.')
    await typeText(page, '/task')
    await expect(page.locator('.milkdown-slash-menu').getByText('Task List', { exact: true })).toBeVisible()
    await page.keyboard.press('Enter')
    await typeText(page, 'Buy milk')
    expect(await save(page)).toMatch(/^First\.\n\n[*-] \[ \] Buy milk\n$/)
  })

  test('table', async ({ page }) => {
    await openDoc(page, 'First.\n')
    await newLineAfter(page, 'First.')
    await typeText(page, '/table')
    await expect(page.locator('.milkdown-slash-menu').getByText('Table', { exact: true })).toBeVisible()
    await page.keyboard.press('Enter')
    await expect(page.locator('.ProseMirror table:visible')).toHaveCount(1)
  })

  test('Escape closes it and leaves the slash as text', async ({ page }) => {
    await openDoc(page, 'First.\n')
    await newLineAfter(page, 'First.')
    await typeText(page, '/')
    await expect(page.locator('.milkdown-slash-menu')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('.milkdown-slash-menu')).toBeHidden()
    await typeText(page, '2 cups')
    expect(await save(page)).toBe('First.\n\n/2 cups\n')
  })
})

test.describe('selection toolbar', () => {
  test('appears on selection and formats it', async ({ page }) => {
    await openDoc(page, 'Hello world here.\n')
    await selectText(page, 'world')
    const toolbar = page.locator('.milkdown-toolbar')
    await expect(toolbar).toBeVisible()
    await toolbar.getByRole('button', { name: 'Bold' }).click()
    await selectText(page, 'here')
    await toolbar.getByRole('button', { name: 'Italic' }).click()
    expect(await save(page)).toMatch(/^Hello (\*\*|__)world(\*\*|__) (\*|_)here(\*|_)\.\n$/)
  })

  test('link button asks for a URL', async ({ page }) => {
    await openDoc(page, 'Hello world here.\n')
    await selectText(page, 'world')
    await page.locator('.milkdown-toolbar').getByRole('button', { name: 'Link' }).click()
    const input = page.locator('.milkdown-link-edit input')
    await expect(input).toBeVisible()
    await input.fill('https://example.com')
    await input.press('Enter')
    expect(await save(page)).toBe('Hello [world](https://example.com) here.\n')
  })
})

test.describe('block handle', () => {
  test('shows on hover; + adds a block below', async ({ page }) => {
    await openDoc(page, 'Alpha.\n\nBeta.\n')
    await editor(page).getByText('Alpha.').hover()
    const handle = page.locator('.milkdown-block-handle')
    await expect(handle).toBeVisible()
    await handle.locator('.operation-item').first().click()
    await typeText(page, 'Inserted')
    const md = await save(page)
    expect(md.indexOf('Inserted')).toBeGreaterThan(md.indexOf('Alpha.'))
    expect(md.indexOf('Inserted')).toBeLessThan(md.indexOf('Beta.'))
  })

  test('drag handle moves a block', async ({ page }) => {
    await openDoc(page, 'Alpha.\n\nBeta.\n\nGamma.\n')
    await editor(page).getByText('Alpha.').hover()
    const grip = page.locator('.milkdown-block-handle .operation-item').last()
    await expect(grip).toBeVisible()
    const target = await editor(page).getByText('Gamma.').boundingBox()
    await grip.hover()
    await page.mouse.down()
    await page.mouse.move(target!.x + 20, target!.y + target!.height - 2, { steps: 12 })
    await page.mouse.up()
    expect(await save(page)).toBe('Beta.\n\nGamma.\n\nAlpha.\n')
  })
})

test.describe('typing shortcuts (Markdown as you type)', () => {
  const cases: [string, string, RegExp][] = [
    ['heading', '## Title', /^Start\.\n\n## Title\n$/],
    ['quote', '> Quoted', /^Start\.\n\n> Quoted\n$/],
    ['bullet list', '- Item', /^Start\.\n\n[*-] Item\n$/],
    ['ordered list', '1. Item', /^Start\.\n\n1\. Item\n$/],
    ['task', '- [ ] Todo', /^Start\.\n\n[*-] \[ \] Todo\n$/],
    ['bold', 'some **bold** text', /^Start\.\n\nsome (\*\*|__)bold(\*\*|__) text\n$/],
    ['inline code', 'run `npm i` now', /^Start\.\n\nrun `npm i` now\n$/],
    ['divider', '---', /^Start\.\n\n(---|\*\*\*|___)\n/],
  ]
  for (const [name, typed, expected] of cases) {
    test(name, async ({ page }) => {
      await openDoc(page, 'Start.\n')
      await newLineAfter(page, 'Start.')
      await typeText(page, typed)
      expect(await save(page)).toMatch(expected)
    })
  }

  test('code fence', async ({ page }) => {
    await openDoc(page, 'Start.\n')
    await newLineAfter(page, 'Start.')
    await typeText(page, '```js ')
    await expect(page.locator('.milkdown-code-block')).toHaveCount(1)
    await typeText(page, 'let a = 1')
    expect(await save(page)).toBe('Start.\n\n```js\nlet a = 1\n```\n')
  })

  test('keyboard formatting: Mod+B, Mod+I', async ({ page }) => {
    await openDoc(page, 'Hello world here.\n')
    await selectText(page, 'world')
    await page.keyboard.press('ControlOrMeta+b')
    await selectText(page, 'here')
    await page.keyboard.press('ControlOrMeta+i')
    expect(await save(page)).toMatch(/^Hello (\*\*|__)world(\*\*|__) (\*|_)here(\*|_)\.\n$/)
  })

  test('Enter continues a list; Enter on an empty item ends it', async ({ page }) => {
    await openDoc(page, '- one\n')
    await caretAfter(page, 'one')
    await typeText(page, '\ntwo\n\nafter')
    expect(await save(page)).toBe('- one\n- two\n\nafter\n')
  })

  test('Tab nests a list item', async ({ page }) => {
    await openDoc(page, '- one\n- two\n')
    await caretAfter(page, 'two')
    await page.keyboard.press('Tab')
    const md = await save(page)
    expect(md).toMatch(/^- one\n {2,4}- two\n$/)
  })
})

test.describe('syntax reveal', () => {
  test('shows Markdown delimiters only around the caret', async ({ page }) => {
    await openDoc(page, 'Plain *soft* and **loud** words.\n')
    await expect(page.locator('.md-syntax')).toHaveCount(0)
    await editor(page).getByText('loud').click()
    await expect(page.locator('.md-syntax')).toHaveText(['**', '**'])
    await editor(page).getByText('soft').click()
    await expect(page.locator('.md-syntax')).toHaveText(['*', '*'])
  })

  test('heading level in the gutter', async ({ page }) => {
    await openDoc(page, '### Third\n\nBody.\n')
    await editor(page).getByText('Third').click()
    await expect(page.locator('.md-syntax-heading')).toHaveText('###')
  })
})

test.describe('rich blocks', () => {
  test('task checkbox toggles the file', async ({ page }) => {
    await openDoc(page, '- [ ] open task\n- [x] done task\n')
    const items = page.locator('.milkdown-list-item-block')
    await items.first().locator('.label-wrapper').click()
    await items.last().locator('.label-wrapper').click()
    expect(await save(page)).toBe('- [x] open task\n- [ ] done task\n')
  })

  test('table: type in cells and Tab between them', async ({ page }) => {
    await openDoc(page, '| a | b |\n|---|---|\n| 1 | 2 |\n')
    await editor(page).locator('td').first().click()
    await page.keyboard.press('End')
    await typeText(page, '0')
    await page.keyboard.press('Tab')
    await page.keyboard.press('End')
    await typeText(page, '0')
    expect(await save(page)).toMatch(/\| *10 *\| *20 *\|/)
  })

  test('code block: edit code and change language', async ({ page }) => {
    await openDoc(page, '```js\nconst x = 1\n```\n')
    const block = page.locator('.milkdown-code-block')
    await block.locator('.cm-content').click()
    await page.keyboard.press('End')
    await typeText(page, '0')
    await block.hover()
    await block.locator('.language-button').click()
    await page.locator('.language-picker input').fill('python')
    await page.locator('.language-picker').getByText('Python', { exact: true }).first().click()
    expect(await save(page)).toBe('```python\nconst x = 10\n```\n')
  })

  test('math renders with KaTeX', async ({ page }) => {
    await openDoc(page, 'Inline $e^{i\\pi}+1=0$ math.\n\n$$\n\\int_0^1 x\\,dx\n$$\n')
    await expect(editor(page).locator('.katex').first()).toBeVisible()
    expect(await editor(page).locator('.katex').count()).toBeGreaterThanOrEqual(2)
  })

  test('dollar amounts stay text', async ({ page }) => {
    await openDoc(page, 'It costs $5 and $10 total.\n')
    await expect(editor(page).locator('.katex')).toHaveCount(0)
    await expect(editor(page)).toContainText('$5 and $10')
  })

  test('relative images resolve against the document folder', async ({ page }) => {
    await openDoc(page, '![pic](./img/cat.png)\n\n![web](https://example.com/a.png)\n')
    const srcs = await editor(page).locator('img:not(.ProseMirror-separator)').evaluateAll((els) => els.map((e) => e.getAttribute('src')))
    expect(srcs[0]).toContain(encodeURIComponent('/docs/img/cat.png'))
    expect(srcs[1]).toBe('https://example.com/a.png')
    expect(await save(page)).toBe('![pic](./img/cat.png)\n\n![web](https://example.com/a.png)\n')
  })

  test('pasting Markdown text becomes formatted blocks', async ({ page }) => {
    await openDoc(page, 'Start.\n')
    await newLineAfter(page, 'Start.')
    await page.evaluate(() => {
      const data = new DataTransfer()
      data.setData('text/plain', '## Pasted\n\n- a\n- b\n')
      document.querySelector('.ProseMirror')!.dispatchEvent(
        new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
      )
    })
    await expect(editor(page).locator('h2')).toHaveText('Pasted')
    expect(await save(page)).toMatch(/^Start\.\n\n## Pasted\n\n[*-] a\n[*-] b\n$/)
  })
})

test.describe('placeholder', () => {
  test('empty document invites "/"', async ({ page }) => {
    await openBlank(page)
    await editor(page).click()
    const empty = editor(page).locator('p').first()
    const hint = await empty.evaluate((p) => getComputedStyle(p, '::before').content)
    expect(hint).toContain('Type / for commands')
  })
})

// Every editor command in the native menu (src-tauri/src/menu.rs), as the
// frontend receives it: a `menu` event with the item id.

import { expect, test } from '@playwright/test'
import { caretAfter, menu, openDoc, save, selectText } from './harness'

const PARA = 'Intro line.\n\nHello world here.\n'

test.describe('block commands', () => {
  for (let level = 1; level <= 6; level++) {
    test(`heading ${level}`, async ({ page }) => {
      await openDoc(page, PARA)
      await caretAfter(page, 'Hello world')
      await menu(page, `block.heading${level}`)
      expect(await save(page)).toBe(`Intro line.\n\n${'#'.repeat(level)} Hello world here.\n`)
    })
  }

  test('paragraph turns a heading back into text', async ({ page }) => {
    await openDoc(page, 'Intro line.\n\n## Hello world here.\n')
    await caretAfter(page, 'Hello world')
    await menu(page, 'block.paragraph')
    expect(await save(page)).toBe(PARA)
  })

  test('quote', async ({ page }) => {
    await openDoc(page, PARA)
    await caretAfter(page, 'Hello world')
    await menu(page, 'block.quote')
    expect(await save(page)).toBe('Intro line.\n\n> Hello world here.\n')
  })

  test('bullet list', async ({ page }) => {
    await openDoc(page, PARA)
    await caretAfter(page, 'Hello world')
    await menu(page, 'block.bulletList')
    expect(await save(page)).toMatch(/^Intro line\.\n\n[*-] Hello world here\.\n$/)
  })

  test('ordered list', async ({ page }) => {
    await openDoc(page, PARA)
    await caretAfter(page, 'Hello world')
    await menu(page, 'block.orderedList')
    expect(await save(page)).toBe('Intro line.\n\n1. Hello world here.\n')
  })

  test('task list toggles on and off', async ({ page }) => {
    await openDoc(page, PARA)
    await caretAfter(page, 'Hello world')
    await menu(page, 'block.taskList')
    expect(await save(page)).toMatch(/^Intro line\.\n\n[*-] \[ \] Hello world here\.\n$/)
    await menu(page, 'block.taskList')
    expect(await save(page)).toMatch(/^Intro line\.\n\n[*-] Hello world here\.\n$/)
  })

  test('code block', async ({ page }) => {
    await openDoc(page, PARA)
    await caretAfter(page, 'Hello world')
    await menu(page, 'block.codeBlock')
    await expect(page.locator('.milkdown-code-block')).toHaveCount(1)
    expect(await save(page)).toContain('```')
  })

  test('table', async ({ page }) => {
    await openDoc(page, PARA)
    await caretAfter(page, 'Hello world')
    await menu(page, 'block.table')
    // Crepe also keeps a hidden drag-preview copy of the table.
    await expect(page.locator('.ProseMirror table:visible')).toHaveCount(1)
    await expect(page.locator('.ProseMirror table:visible tr')).toHaveCount(3)
    const md = await save(page)
    expect(md).toMatch(/\| *\| *\| *\|/)
    expect(md.split('\n').filter((l) => l.startsWith('|'))).toHaveLength(4) // header, rule, 2 rows
  })

  test('horizontal rule', async ({ page }) => {
    await openDoc(page, PARA)
    await caretAfter(page, 'Hello world')
    await menu(page, 'block.rule')
    await expect(page.locator('.ProseMirror hr')).toHaveCount(1)
    expect(await save(page)).toMatch(/\n(---|\*\*\*|___)\n/)
  })
})

test.describe('mark commands', () => {
  const cases: [string, RegExp][] = [
    ['mark.strong', /Hello (\*\*|__)world(\*\*|__) here\./],
    ['mark.emphasis', /Hello (\*|_)world(\*|_) here\./],
    ['mark.code', /Hello `world` here\./],
    ['mark.strike', /Hello ~~world~~ here\./],
  ]
  for (const [id, expected] of cases) {
    test(id, async ({ page }) => {
      await openDoc(page, PARA)
      await selectText(page, 'world')
      await menu(page, id)
      expect(await save(page)).toMatch(expected)
    })

    test(`${id} toggles off again`, async ({ page }) => {
      await openDoc(page, PARA)
      await selectText(page, 'world')
      await menu(page, id)
      await selectText(page, 'world')
      await menu(page, id)
      expect(await save(page)).toBe(PARA)
    })
  }

  test('mark.link opens the link editor and applies the URL', async ({ page }) => {
    await openDoc(page, PARA)
    await selectText(page, 'world')
    await menu(page, 'mark.link')
    const input = page.locator('.milkdown-link-edit input')
    await expect(input).toBeVisible()
    await input.fill('https://example.com')
    await input.press('Enter')
    expect(await save(page)).toContain('Hello [world](https://example.com) here.')
  })
})

test.describe('history', () => {
  test('undo and redo', async ({ page }) => {
    await openDoc(page, PARA)
    await caretAfter(page, 'Hello world')
    await page.keyboard.type(' Typed')
    await expect(page.locator('.ProseMirror')).toContainText('here. Typed')
    await menu(page, 'edit.undo')
    await expect(page.locator('.ProseMirror')).not.toContainText('Typed')
    await menu(page, 'edit.redo')
    await expect(page.locator('.ProseMirror')).toContainText('here. Typed')
  })
})

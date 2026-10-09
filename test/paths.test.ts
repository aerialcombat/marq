import { expect, test } from 'vitest'
import { baseName, dirName, resolveAgainst } from '../src/app/paths'

test('baseName / dirName', () => {
  expect(baseName('/a/b/c.md')).toBe('c.md')
  expect(baseName('C:\\a\\c.md')).toBe('c.md')
  expect(dirName('/a/b/c.md')).toBe('/a/b')
  expect(dirName('/c.md')).toBe('/')
  expect(dirName('C:\\a\\c.md')).toBe('C:\\a')
})

test.each([
  ['/docs', './img.png', { kind: 'file', path: '/docs/img.png' }],
  ['/docs/sub', '../img%20one.png', { kind: 'file', path: '/docs/img one.png' }],
  ['/docs', '/abs/x.png', { kind: 'file', path: '/abs/x.png' }],
  ['C:\\docs', 'img\\a.png', { kind: 'file', path: 'C:\\docs\\img\\a.png' }],
  ['C:\\docs', 'D:\\x.png', { kind: 'file', path: 'D:\\x.png' }],
  ['/docs', 'https://x.com/a.png', { kind: 'url', url: 'https://x.com/a.png' }],
  ['/docs', 'data:image/png;base64,AA', { kind: 'url', url: 'data:image/png;base64,AA' }],
  [null, 'img.png', { kind: 'url', url: 'img.png' }],
])('resolve %s + %s', (dir, src, expected) => {
  expect(resolveAgainst(dir, src)).toEqual(expected)
})

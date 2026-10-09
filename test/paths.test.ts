import { expect, test } from 'vitest'
import { baseName, dirName, resolveAgainst } from '../src/app/paths'

test.each([
  ['/a/b/c.md', 'c.md', '/a/b'],
  ['/c.md', 'c.md', '/'],
  ['C:\\a\\c.md', 'c.md', 'C:\\a'],
  ['C:\\c.md', 'c.md', 'C:\\'],
  ['C:/a/c.md', 'c.md', 'C:/a'],
  ['D:\\Users\\Zoë\\Notes & Ideas\\read me.md', 'read me.md', 'D:\\Users\\Zoë\\Notes & Ideas'],
  ['\\\\server\\share\\docs\\c.md', 'c.md', '\\\\server\\share\\docs'],
  ['\\\\server\\share\\c.md', 'c.md', '\\\\server\\share\\'],
  ['\\\\?\\C:\\a\\c.md', 'c.md', '\\\\?\\C:\\a'],
  ['c.md', 'c.md', ''],
])('baseName / dirName %s', (path, base, dir) => {
  expect(baseName(path)).toBe(base)
  expect(dirName(path)).toBe(dir)
})

test.each([
  // POSIX
  ['/docs', './img.png', { kind: 'file', path: '/docs/img.png' }],
  ['/docs/sub', '../img%20one.png', { kind: 'file', path: '/docs/img one.png' }],
  ['/docs', '/abs/x.png', { kind: 'file', path: '/abs/x.png' }],
  ['/', 'img.png', { kind: 'file', path: '/img.png' }],
  ['/docs', '../../../x.png', { kind: 'file', path: '/x.png' }],
  ['/docs', 'file:///Users/a/x%20y.png', { kind: 'file', path: '/Users/a/x y.png' }],
  // Windows drive paths
  ['C:\\docs', 'img\\a.png', { kind: 'file', path: 'C:\\docs\\img\\a.png' }],
  ['C:\\Users\\x', './img/a.png', { kind: 'file', path: 'C:\\Users\\x\\img\\a.png' }],
  ['C:\\Users\\x\\notes', '../img/a%20b.png', { kind: 'file', path: 'C:\\Users\\x\\img\\a b.png' }],
  ['C:\\', 'img.png', { kind: 'file', path: 'C:\\img.png' }],
  ['C:\\docs', '../../../x.png', { kind: 'file', path: 'C:\\x.png' }],
  ['C:\\docs', 'D:\\x.png', { kind: 'file', path: 'D:\\x.png' }],
  ['C:\\docs', 'D:/x.png', { kind: 'file', path: 'D:/x.png' }],
  ['C:\\docs\\sub', '/img/a.png', { kind: 'file', path: 'C:\\img\\a.png' }],
  ['C:/docs', 'img/a.png', { kind: 'file', path: 'C:/docs/img/a.png' }],
  ['C:\\docs', 'file:///C:/Users/a/x%20y.png', { kind: 'file', path: 'C:\\Users\\a\\x y.png' }],
  ['C:\\docs', 'img/a.png?v=2#frag', { kind: 'file', path: 'C:\\docs\\img\\a.png' }],
  // Network shares (UNC)
  ['\\\\server\\share\\docs', 'img/a.png', { kind: 'file', path: '\\\\server\\share\\docs\\img\\a.png' }],
  ['\\\\server\\share', 'a.png', { kind: 'file', path: '\\\\server\\share\\a.png' }],
  ['\\\\server\\share\\docs', '../../../a.png', { kind: 'file', path: '\\\\server\\share\\a.png' }],
  ['\\\\server\\share\\docs', '/img/a.png', { kind: 'file', path: '\\\\server\\share\\img\\a.png' }],
  ['C:\\docs', '\\\\server\\share\\a.png', { kind: 'file', path: '\\\\server\\share\\a.png' }],
  ['C:\\docs', 'file://server/share/a%20b.png', { kind: 'file', path: '\\\\server\\share\\a b.png' }],
  // URLs
  ['/docs', 'https://x.com/a.png', { kind: 'url', url: 'https://x.com/a.png' }],
  ['C:\\docs', 'https://x.com/a.png', { kind: 'url', url: 'https://x.com/a.png' }],
  ['/docs', '//cdn.x.com/a.png', { kind: 'url', url: '//cdn.x.com/a.png' }],
  ['/docs', 'data:image/png;base64,AA', { kind: 'url', url: 'data:image/png;base64,AA' }],
  [null, 'img.png', { kind: 'url', url: 'img.png' }],
])('resolve %s + %s', (dir, src, expected) => {
  expect(resolveAgainst(dir, src)).toEqual(expected)
})

test('a document at a drive root resolves images beside it', () => {
  const doc = 'C:\\readme.md'
  expect(resolveAgainst(dirName(doc), './img/a.png')).toEqual({ kind: 'file', path: 'C:\\img\\a.png' })
})

import { describe, expect, test } from 'vitest'
import { assetName, isImage, timestamp } from '../src/core/assets'

const now = new Date(2026, 9, 10, 15, 30, 12)

describe('asset names', () => {
  test('clipboard images get a timestamped name', () => {
    expect(timestamp(now)).toBe('20261010-153012')
    expect(assetName({ name: 'image.png', type: 'image/png' }, now)).toBe('image-20261010-153012.png')
    expect(assetName({ name: '', type: 'image/jpeg' }, now)).toBe('image-20261010-153012.jpg')
    expect(assetName({ type: 'image/svg+xml' }, now)).toBe('image-20261010-153012.svg')
  })

  test('named files keep a tidy, URL-safe version of their name', () => {
    expect(assetName({ name: 'My Cat (1).png', type: 'image/png' }, now)).toBe('My-Cat-1.png')
    expect(assetName({ name: '../../etc/passwd.png' }, now)).toBe('etc-passwd.png')
    expect(assetName({ name: '스크린샷 2026.PNG' }, now)).toBe('스크린샷-2026.png')
    expect(assetName({ name: '.hidden.gif' }, now)).toBe('hidden.gif')
  })

  test('image detection by type or extension', () => {
    expect(isImage({ type: 'image/png' })).toBe(true)
    expect(isImage({ type: 'application/pdf', name: 'x.png' })).toBe(false)
    expect(isImage({ name: '/a/b/photo.JPEG' })).toBe(true)
    expect(isImage({ name: 'notes.txt' })).toBe(false)
  })
})

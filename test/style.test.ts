import { expect, test } from 'vitest'
import { defaultStyle, detectStyle } from '../src/core/style'

test('defaults for an empty document', () => {
  expect(detectStyle('')).toEqual(defaultStyle)
})

test('detects the author’s markers, ignoring code', () => {
  const style = detectStyle(
    ['* a', '* b', '', '_em_ and __strong__', '', '~~~', '- not a bullet', '**not strong**', '~~~', '', '***'].join('\n')
  )
  expect(style).toMatchObject({ bullet: '*', emphasis: '_', strong: '_', fence: '~', rule: '*' })
})

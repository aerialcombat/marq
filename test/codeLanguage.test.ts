import { describe, expect, it } from 'vitest'
import { fenceId } from '../src/editor/codeLanguage'

describe('fenceId', () => {
  it('uses the conventional lowercase fence id for picker names', () => {
    expect(fenceId('Python')).toBe('python')
    expect(fenceId('JavaScript')).toBe('javascript')
    expect(fenceId('C++')).toBe('c++')
    expect(fenceId('C#')).toBe('csharp')
    expect(fenceId('F#')).toBe('fsharp')
    expect(fenceId('Common Lisp')).toBe('lisp')
    expect(fenceId('Objective-C')).toBe('objective-c')
  })

  it('leaves languages it does not know alone', () => {
    expect(fenceId('mermaid')).toBe('mermaid')
    expect(fenceId('MyLang')).toBe('MyLang')
  })
})

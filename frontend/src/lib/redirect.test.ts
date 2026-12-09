import { describe, expect, it } from 'vitest'
import { safeNext } from './redirect'

describe('safeNext', () => {
  it('allows paths on this site', () => {
    expect(safeNext('/account')).toBe('/account')
    expect(safeNext('/store?q=elden&page=2')).toBe('/store?q=elden&page=2')
  })

  it('sends anything else to the homepage', () => {
    expect(safeNext(null)).toBe('/')
    expect(safeNext('')).toBe('/')
    expect(safeNext('https://evil.example')).toBe('/')
    expect(safeNext('//evil.example')).toBe('/')
    expect(safeNext('/\\evil.example')).toBe('/')
    expect(safeNext('javascript:alert(1)')).toBe('/')
  })
})

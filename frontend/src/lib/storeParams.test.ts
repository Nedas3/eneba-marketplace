import { describe, expect, it } from 'vitest'
import {
  cleanParams,
  clearFilters,
  getList,
  hasFilters,
  parsePriceInput,
  toggleListValue,
  toQueryString,
  withParam,
  withPriceRange,
} from './storeParams'

const params = (query: string) => new URLSearchParams(query)
const qs = (p: URLSearchParams) => toQueryString(p)

describe('store URL parameters', () => {
  it('keeps only known, non-empty parameters in a fixed order', () => {
    expect(qs(cleanParams(params('sort=name&utm_source=x&q=witcher&genre=&platform=steam')))).toBe(
      'q=witcher&platform=steam&sort=name',
    )
  })

  it('ticks and unticks options in a comma list and goes back to page 1', () => {
    const ticked = toggleListValue(params('platform=steam&page=3'), 'platform', 'xbox')
    expect(qs(ticked)).toBe('platform=steam,xbox')
    expect(getList(ticked, 'platform')).toEqual(['steam', 'xbox'])

    expect(qs(toggleListValue(ticked, 'platform', 'steam'))).toBe('platform=xbox')
    expect(qs(toggleListValue(params('platform=xbox'), 'platform', 'xbox'))).toBe('')
  })

  it('keeps the page only when the page itself changes', () => {
    expect(qs(withParam(params('q=elden&page=2'), 'page', '3'))).toBe('q=elden&page=3')
    expect(qs(withParam(params('q=elden&page=2'), 'sort', 'name'))).toBe('q=elden&sort=name')
    expect(qs(withParam(params('q=elden&sort=name'), 'sort', null))).toBe('q=elden')
  })

  it('sets and clears the price range', () => {
    expect(qs(withPriceRange(params('page=2'), '5', '19.99'))).toBe('price_min=5&price_max=19.99')
    expect(qs(withPriceRange(params('price_min=5&price_max=20'), '', '20'))).toBe('price_max=20')
  })

  it('clears filters but keeps the search and sort', () => {
    const p = params('q=witcher&platform=xbox&genre=rpg&price_max=20&sort=price_asc&page=2')
    expect(hasFilters(p)).toBe(true)
    expect(qs(clearFilters(p))).toBe('q=witcher&sort=price_asc')
    expect(hasFilters(clearFilters(p))).toBe(false)
  })

  it('reads prices typed with a dot or a comma', () => {
    expect(parsePriceInput('')).toBeNull()
    expect(parsePriceInput(' 10 ')).toBe(10)
    expect(parsePriceInput('9,99')).toBe(9.99)
    expect(parsePriceInput('9.5')).toBe(9.5)
    expect(parsePriceInput('-1')).toBe('invalid')
    expect(parsePriceInput('abc')).toBe('invalid')
    expect(parsePriceInput('1.999')).toBe('invalid')
    expect(parsePriceInput('10001')).toBe('invalid')
  })
})

/**
 * Store page state lives in the URL, using the same parameter names as
 * GET /api/products, so the page can pass its query string straight through and
 * links, refresh and the back button keep the filters.
 */

export const STORE_PARAMS = ['q', 'platform', 'region', 'genre', 'type', 'price_min', 'price_max', 'sort', 'page'] as const
export type StoreParam = (typeof STORE_PARAMS)[number]

/** Filters that hold a comma-separated list of slugs (OR within the list). */
export type ListParam = 'platform' | 'region' | 'genre' | 'type'

const FILTER_PARAMS: StoreParam[] = ['platform', 'region', 'genre', 'type', 'price_min', 'price_max']

/** Known parameters only, empty values dropped, in a fixed order (stable cache key). */
export function cleanParams(params: URLSearchParams): URLSearchParams {
  const clean = new URLSearchParams()
  for (const key of STORE_PARAMS) {
    const value = params.get(key)?.trim()
    if (value) clean.set(key, value)
  }
  return clean
}

/** Query string with readable commas: "platform=steam,xbox" instead of "steam%2Cxbox". */
export function toQueryString(params: URLSearchParams): string {
  return params.toString().replace(/%2C/gi, ',')
}

export function getList(params: URLSearchParams, key: ListParam): string[] {
  return (params.get(key) ?? '').split(',').filter(Boolean)
}

/** Copy with one parameter set (removed when empty). Any change except the page goes back to page 1. */
export function withParam(params: URLSearchParams, key: StoreParam, value: string | null): URLSearchParams {
  const next = new URLSearchParams(params)
  if (value === null || value.trim() === '') next.delete(key)
  else next.set(key, value.trim())
  if (key !== 'page') next.delete('page')
  return cleanParams(next)
}

/** Tick or untick one option of a list filter. */
export function toggleListValue(params: URLSearchParams, key: ListParam, value: string): URLSearchParams {
  const current = getList(params, key)
  const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value]
  return withParam(params, key, next.join(','))
}

/** Prices in euros as the user typed them, already checked with parsePriceInput. */
export function withPriceRange(params: URLSearchParams, min: string, max: string): URLSearchParams {
  return withParam(withParam(params, 'price_min', min), 'price_max', max)
}

export function hasFilters(params: URLSearchParams): boolean {
  return FILTER_PARAMS.some((key) => params.has(key))
}

/** Remove every filter but keep the search term and sort. */
export function clearFilters(params: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(params)
  for (const key of [...FILTER_PARAMS, 'page']) next.delete(key)
  return cleanParams(next)
}

/** The API's limits for price filters, in euros. */
export const MAX_PRICE_EUROS = 10_000

/** "" → null (no limit); "9,99" or "9.99" → 9.99; anything else → 'invalid'. */
export function parsePriceInput(value: string): number | null | 'invalid' {
  const trimmed = value.trim()
  if (trimmed === '') return null
  if (!/^\d+([.,]\d{1,2})?$/.test(trimmed)) return 'invalid'
  const euros = Number(trimmed.replace(',', '.'))
  return euros <= MAX_PRICE_EUROS ? euros : 'invalid'
}

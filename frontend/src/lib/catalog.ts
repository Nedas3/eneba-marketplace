import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { apiGet } from './api'
import type { FilterOptions, ProductDetail, ProductListResponse, ProductType, SearchSuggestion } from './types'

/** Same minimum as the API's validation of q. */
export const MIN_SEARCH_LENGTH = 2

/**
 * Store listing; params is the query string, e.g. "sort=price_asc&platform=xbox".
 * The previous results stay (isPlaceholderData) while new filters load.
 */
export function useProducts(params: string) {
  return useQuery<ProductListResponse>({
    queryKey: ['products', params],
    queryFn: ({ signal }) => apiGet<ProductListResponse>(`/products?${params}`, { signal }),
    placeholderData: keepPreviousData,
  })
}

/** Filter options with display names; they rarely change, so cache them for the session. */
export function useFilterOptions() {
  return useQuery({
    queryKey: ['filters'],
    queryFn: () => apiGet<FilterOptions>('/filters'),
    staleTime: Infinity,
  })
}

/** Display name for a platform slug, falling back to the slug while options load. */
export function usePlatformName(slug: string): string {
  const { data } = useFilterOptions()
  return data?.platforms.find((p) => p.slug === slug)?.name ?? slug
}

/** Display label for a product type ("gift_card" → "Gift card"). */
export function useTypeLabel(type: ProductType): string {
  const { data } = useFilterOptions()
  return data?.types.find((t) => t.value === type)?.label ?? type
}

/**
 * Autocomplete matches for a (debounced) search term. TanStack Query passes an
 * AbortSignal: when the term changes, the request for the old term is cancelled.
 * The previous list stays visible while the next one loads.
 */
export function useSearchSuggestions(term: string) {
  const q = term.trim()

  return useQuery<SearchSuggestion[]>({
    queryKey: ['search-suggest', q],
    queryFn: ({ signal }) =>
      apiGet<{ data: SearchSuggestion[] }>(`/search/suggest?q=${encodeURIComponent(q)}`, { signal }).then(
        (response) => response.data,
      ),
    enabled: q.length >= MIN_SEARCH_LENGTH,
    placeholderData: keepPreviousData,
  })
}

/** Product page data: details, DLCs or base game, and every seller's offer. */
export function useProduct(slug: string) {
  return useQuery<ProductDetail>({
    queryKey: ['product', slug],
    queryFn: ({ signal }) =>
      apiGet<{ data: ProductDetail }>(`/products/${encodeURIComponent(slug)}`, { signal }).then((r) => r.data),
  })
}

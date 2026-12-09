import { useQuery } from '@tanstack/react-query'
import { apiGet } from './api'
import type { FilterOptions, ProductListResponse } from './types'

/** Store listing; params is the query string, e.g. "sort=price_asc&platform=xbox". */
export function useProducts(params: string) {
  return useQuery({
    queryKey: ['products', params],
    queryFn: () => apiGet<ProductListResponse>(`/products?${params}`),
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

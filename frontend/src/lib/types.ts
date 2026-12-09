/** Shapes of the Laravel API responses (see backend/app/Http/Resources). */

export type ProductType = 'game' | 'dlc' | 'gift_card' | 'subscription'

/** GET /api/products item */
export interface ProductListItem {
  id: number
  slug: string
  name: string
  type: ProductType
  cover_image_url: string | null
  /** Cheapest offer with an available key; null = out of stock. */
  lowest_price_cents: number | null
  retail_price_cents: number
  discount_percent: number
  /** Platform slugs, e.g. ['steam', 'xbox'] */
  platforms: string[]
  in_stock: boolean
}

export type FacetCounts = Record<string, number>

/** GET /api/products */
export interface ProductListResponse {
  data: ProductListItem[]
  meta: { current_page: number; last_page: number; per_page: number; total: number }
  facets: { platform: FacetCounts; region: FacetCounts; genre: FacetCounts; type: FacetCounts }
  /** Only present when searching: closest name when nothing matched. */
  suggestion?: string | null
}

/** GET /api/search/suggest item */
export interface SearchSuggestion {
  slug: string
  name: string
  type: ProductType
  cover_image_url: string | null
  lowest_price_cents: number | null
}

export interface FilterOption {
  slug: string
  name: string
}

/** GET /api/filters */
export interface FilterOptions {
  platforms: FilterOption[]
  regions: FilterOption[]
  genres: FilterOption[]
  types: { value: ProductType; label: string }[]
  price: { min_cents: number | null; max_cents: number | null }
}

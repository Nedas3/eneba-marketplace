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

export interface NamedRef {
  slug: string
  name: string
}

/** GET /api/products/{slug} offer: a seller's price, only listed while it has keys. */
export interface Offer {
  id: number
  price_cents: number
  /** Keys available right now. */
  stock: number
  seller: NamedRef & { rating: number; completed_sales: number }
  platform: NamedRef
  region: NamedRef
}

/** GET /api/products/{slug} */
export interface ProductDetail {
  id: number
  slug: string
  name: string
  type: ProductType
  short_description: string | null
  description: string | null
  cover_image_url: string | null
  screenshots: string[]
  developer: string | null
  publisher: string | null
  release_date: string | null
  metacritic: number | null
  genres: NamedRef[]
  retail_price_cents: number
  lowest_price_cents: number | null
  discount_percent: number
  in_stock: boolean
  /** The base game, for a DLC. */
  parent: (NamedRef & { cover_image_url: string | null }) | null
  dlcs: ProductListItem[]
  /** Cheapest first. */
  offers: Offer[]
}

/** GET /api/cart line. available = the offer still has enough keys for this quantity. */
export interface CartLine {
  offer_id: number
  quantity: number
  price_cents: number
  line_total_cents: number
  stock: number
  available: boolean
  product: { slug: string; name: string; type: ProductType; cover_image_url: string | null }
  seller: { name: string; rating: number }
  platform: NamedRef
  region: NamedRef
}

/** GET /api/cart. count = number of keys; total_cents only counts available lines. */
export interface Cart {
  items: CartLine[]
  count: number
  total_cents: number
}

export type CartSkipReason = 'not_found' | 'sold_out'

/** POST /api/cart/merge */
export interface CartMergeResponse {
  data: Cart
  skipped: { offer_id: number; reason: CartSkipReason }[]
}

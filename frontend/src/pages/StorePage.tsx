import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Button } from '../components/Button'
import { ProductCard } from '../components/ProductCard'
import { ServerWakeNotice } from '../components/ServerWakeNotice'
import { ProductCardSkeleton } from '../components/Skeleton'
import { ActiveFilters, type FilterChip } from '../components/store/ActiveFilters'
import { FilterSidebar } from '../components/store/FilterSidebar'
import { Pagination } from '../components/store/Pagination'
import { SortSelect } from '../components/store/SortSelect'
import { ApiError } from '../lib/api'
import { useFilterOptions, useProducts } from '../lib/catalog'
import { cn } from '../lib/cn'
import {
  cleanParams,
  clearFilters,
  getList,
  hasFilters,
  toggleListValue,
  toQueryString,
  withParam,
  withPriceRange,
  type ListParam,
} from '../lib/storeParams'
import type { FilterOptions } from '../lib/types'

/** Store and search results: all state is in the URL (see lib/storeParams). */
export function StorePage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const [filtersOpen, setFiltersOpen] = useState(false)

  const params = cleanParams(searchParams)
  const products = useProducts(toQueryString(params))
  const options = useFilterOptions()

  const q = params.get('q')
  const href = (next: URLSearchParams) => `/store?${toQueryString(next)}`.replace(/\?$/, '')
  // Filter and sort changes keep the scroll position (pagination links do scroll up).
  const go = (next: URLSearchParams) => navigate(href(next), { preventScrollReset: true })

  // The mobile filter panel covers the page: stop the page behind it from scrolling.
  useEffect(() => {
    document.body.style.overflow = filtersOpen ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [filtersOpen])

  const data = products.data
  const total = data?.meta.total ?? 0
  const invalidLink = products.error instanceof ApiError && products.error.status === 422

  const sidebar = (
    <FilterSidebar
      params={params}
      options={options.data}
      facets={data?.facets}
      onToggle={(key, value) => go(toggleListValue(params, key, value))}
      onPrice={(min, max) => go(withPriceRange(params, min, max))}
    />
  )

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">{q ? `Results for “${q}”` : 'All products'}</h1>
          {data && (
            <p className="text-sm text-muted" aria-live="polite">
              {total.toLocaleString('en-IE')} {total === 1 ? 'result' : 'results'}
            </p>
          )}
        </div>
        <div className="flex items-center gap-3">
          <Button variant="secondary" className="lg:hidden" onClick={() => setFiltersOpen(true)}>
            Filters
          </Button>
          <SortSelect
            value={params.get('sort')}
            searching={q !== null}
            onChange={(sort) => go(withParam(params, 'sort', sort))}
          />
        </div>
      </div>

      <ActiveFilters chips={filterChips(params, options.data)} clearHref={href(clearFilters(params))} />

      <div className="flex gap-8">
        <aside className="hidden w-60 shrink-0 lg:block" aria-label="Filters">
          {sidebar}
        </aside>

        {filtersOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Filters"
            className="fixed inset-0 z-50 overflow-y-auto bg-page p-4 lg:hidden"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold">Filters</h2>
              <Button variant="ghost" onClick={() => setFiltersOpen(false)} aria-label="Close filters">
                ✕
              </Button>
            </div>
            {sidebar}
            <div className="sticky bottom-0 mt-6 bg-page py-3">
              <Button className="w-full" onClick={() => setFiltersOpen(false)}>
                Show {total.toLocaleString('en-IE')} results
              </Button>
            </div>
          </div>
        )}

        <section className="min-w-0 flex-1 space-y-6" aria-label="Products">
          <ServerWakeNotice loading={products.isPending} />

          {invalidLink && (
            <Message>
              This link contains filters we don't understand.{' '}
              <Link to="/store" className="font-medium text-accent hover:underline">
                Clear filters
              </Link>
            </Message>
          )}
          {products.isError && !invalidLink && (
            <Message>
              Could not load products.{' '}
              <button type="button" onClick={() => products.refetch()} className="font-medium text-accent hover:underline">
                Try again
              </button>
            </Message>
          )}

          {data && total === 0 && (
            <Message>
              {q && data.suggestion ? (
                <>
                  No results for “{q}”. Did you mean{' '}
                  <Link to={href(withParam(params, 'q', data.suggestion))} className="font-bold text-accent hover:underline">
                    {data.suggestion}
                  </Link>
                  ?
                </>
              ) : (
                <>
                  No products match {q ? `“${q}”` : 'these filters'}.{' '}
                  {hasFilters(params) && (
                    <Link to={href(clearFilters(params))} className="font-medium text-accent hover:underline">
                      Clear filters
                    </Link>
                  )}
                </>
              )}
            </Message>
          )}

          <div
            className={cn(
              'grid grid-cols-2 gap-4 transition-opacity sm:grid-cols-3 xl:grid-cols-4',
              products.isPlaceholderData && 'opacity-50',
            )}
          >
            {products.isPending && Array.from({ length: 12 }, (_, i) => <ProductCardSkeleton key={i} />)}
            {data?.data.map((product) => <ProductCard key={product.id} product={product} />)}
          </div>

          {data && (
            <Pagination
              current={data.meta.current_page}
              last={data.meta.last_page}
              hrefFor={(page) => href(withParam(params, 'page', page === 1 ? null : String(page)))}
            />
          )}
        </section>
      </div>
    </div>
  )
}

function Message({ children }: { children: React.ReactNode }) {
  return <p className="rounded-md bg-raised px-4 py-3 text-sm">{children}</p>
}

const LIST_FILTERS: ListParam[] = ['platform', 'type', 'genre', 'region']

/** One removable chip per ticked option, plus one for the price range. */
function filterChips(params: URLSearchParams, options: FilterOptions | undefined): FilterChip[] {
  const labelFor = (key: ListParam, value: string): string => {
    if (key === 'type') return options?.types.find((t) => t.value === value)?.label ?? value
    const list = { platform: options?.platforms, genre: options?.genres, region: options?.regions }[key]
    return list?.find((item) => item.slug === value)?.name ?? value
  }
  const toHref = (next: URLSearchParams) => `/store?${toQueryString(next)}`.replace(/\?$/, '')

  const chips: FilterChip[] = LIST_FILTERS.flatMap((key) =>
    getList(params, key).map((value) => ({
      key: `${key}-${value}`,
      label: labelFor(key, value),
      href: toHref(toggleListValue(params, key, value)),
    })),
  )

  const min = params.get('price_min')
  const max = params.get('price_max')
  if (min || max) {
    chips.push({
      key: 'price',
      label: min && max ? `€${min} – €${max}` : min ? `From €${min}` : `Up to €${max}`,
      href: toHref(withPriceRange(params, '', '')),
    })
  }

  return chips
}

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, apiGet } from '../lib/api'
import type { FilterOptions, ProductListItem, ProductListResponse } from '../lib/types'
import { StorePage } from './StorePage'

// Fake API (keeps the real ApiError class).
vi.mock('../lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/api')>()),
  apiGet: vi.fn(),
}))
const mockApiGet = vi.mocked(apiGet)

const filterOptions: FilterOptions = {
  platforms: [
    { slug: 'steam', name: 'Steam' },
    { slug: 'xbox', name: 'Xbox' },
  ],
  regions: [{ slug: 'global', name: 'Global' }],
  genres: [
    { slug: 'action', name: 'Action' },
    { slug: 'rpg', name: 'RPG' },
  ],
  types: [
    { value: 'game', label: 'Game' },
    { value: 'dlc', label: 'DLC' },
  ],
  price: { min_cents: 99, max_cents: 5459 },
}

const product = (id: number, name: string): ProductListItem => ({
  id,
  slug: `product-${id}`,
  name,
  type: 'game',
  cover_image_url: null,
  lowest_price_cents: 999,
  retail_price_cents: 1999,
  discount_percent: 50,
  platforms: ['steam'],
  in_stock: true,
})

function listing(query: URLSearchParams): ProductListResponse {
  if (query.get('q') === 'eldn rng') {
    return {
      data: [],
      meta: { current_page: 1, last_page: 1, per_page: 24, total: 0 },
      facets: { platform: {}, region: {}, genre: {}, type: {} },
      suggestion: 'ELDEN RING',
    }
  }
  return {
    data: [product(1, 'Witcher 3'), product(2, 'Elden Ring')],
    meta: { current_page: Number(query.get('page') ?? 1), last_page: 3, per_page: 24, total: 50 },
    facets: { platform: { steam: 40, xbox: 10 }, region: { global: 50 }, genre: { rpg: 5 }, type: { game: 50 } },
  }
}

function fakeApi(path: string) {
  if (path === '/filters') return Promise.resolve(filterOptions)
  if (path.startsWith('/products')) {
    const query = new URLSearchParams(path.split('?')[1])
    if (query.get('sort') === 'bogus') return Promise.reject(new ApiError(422, { message: 'invalid' }))
    return Promise.resolve(listing(query))
  }
  return Promise.reject(new Error(`unexpected request ${path}`))
}

const productRequests = () =>
  mockApiGet.mock.calls.map(([path]) => path).filter((path) => path.startsWith('/products'))

function CurrentUrl() {
  const location = useLocation()
  return <p data-testid="url">{location.pathname + location.search}</p>
}

function renderStore(url: string) {
  const router = createMemoryRouter(
    [
      {
        path: '/store',
        element: (
          <>
            <StorePage />
            <CurrentUrl />
          </>
        ),
      },
    ],
    { initialEntries: [url] },
  )
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return userEvent.setup()
}

const currentUrl = () => decodeURIComponent(screen.getByTestId('url').textContent ?? '')
const sidebar = () => within(screen.getByRole('complementary', { name: 'Filters' }))

describe('StorePage', () => {
  beforeEach(() => {
    mockApiGet.mockReset()
    mockApiGet.mockImplementation(fakeApi as typeof apiGet)
  })

  it('lists products with the total and counts next to each option', async () => {
    renderStore('/store')

    expect(await screen.findByText('Witcher 3')).toBeInTheDocument()
    expect(screen.getByText('50 results')).toBeInTheDocument()

    const xbox = await sidebar().findByRole('checkbox', { name: /Xbox/ })
    expect(xbox.closest('label')).toHaveTextContent('10')
    // No results for Action: greyed out and not tickable.
    expect(sidebar().getByRole('checkbox', { name: /Action/ })).toBeDisabled()
  })

  it('ticking a filter updates the URL and the API request', async () => {
    const user = renderStore('/store?sort=price_asc&page=2')

    await user.click(await sidebar().findByRole('checkbox', { name: /Xbox/ }))

    expect(currentUrl()).toBe('/store?platform=xbox&sort=price_asc') // back to page 1
    expect(productRequests().at(-1)).toBe('/products?platform=xbox&sort=price_asc')
    expect(sidebar().getByRole('checkbox', { name: /Xbox/ })).toBeChecked()
  })

  it('shows active filters as chips and clears them, keeping the search', async () => {
    const user = renderStore('/store?q=witcher&platform=xbox&price_max=20')

    expect(await screen.findByRole('link', { name: 'Remove filter Xbox' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Remove filter Up to €20' })).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Clear filters' }))

    expect(currentUrl()).toBe('/store?q=witcher')
  })

  it('applies a price range and rejects min above max', async () => {
    const user = renderStore('/store')
    const min = await sidebar().findByLabelText('Minimum price in euros')
    const max = sidebar().getByLabelText('Maximum price in euros')

    await user.type(min, '30')
    await user.type(max, '10')
    await user.click(sidebar().getByRole('button', { name: 'Apply' }))
    expect(sidebar().getByRole('alert')).toHaveTextContent('minimum price is higher')
    expect(currentUrl()).toBe('/store')

    await user.clear(max)
    await user.type(max, '39,99')
    await user.click(sidebar().getByRole('button', { name: 'Apply' }))
    expect(currentUrl()).toBe('/store?price_min=30&price_max=39.99')
  })

  it('offers "Did you mean" when a search finds nothing', async () => {
    renderStore('/store?q=eldn rng')

    const link = await screen.findByRole('link', { name: 'ELDEN RING' })
    expect(screen.getByText(/No results for “eldn rng”/)).toBeInTheDocument()
    expect(decodeURIComponent(link.getAttribute('href') ?? '').replaceAll('+', ' ')).toBe('/store?q=ELDEN RING')
  })

  it('moves between pages', async () => {
    const user = renderStore('/store?genre=rpg')

    await user.click(await screen.findByRole('link', { name: 'Next page' }))

    expect(currentUrl()).toBe('/store?genre=rpg&page=2')
    expect(await screen.findByRole('link', { name: 'Page 2' })).toHaveAttribute('aria-current', 'page')
  })

  it('explains links with invalid filters', async () => {
    renderStore('/store?sort=bogus')

    expect(await screen.findByText(/filters we don't understand/)).toBeInTheDocument()
  })

  it('explains a failed product list and loads it on Try again', async () => {
    let down = true
    mockApiGet.mockImplementation(((path: string) =>
      down && path.startsWith('/products') ? Promise.reject(new TypeError('Failed to fetch')) : fakeApi(path)) as typeof apiGet)
    const user = renderStore('/store')

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("Couldn't load products. Can't reach the server.")

    down = false
    await user.click(within(alert).getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText('Witcher 3')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

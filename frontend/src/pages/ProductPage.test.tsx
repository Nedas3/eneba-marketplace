import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, apiGet } from '../lib/api'
import { AuthProvider } from '../lib/AuthProvider'
import { CartProvider } from '../lib/CartProvider'
import { getGuestCart } from '../lib/guestCart'
import type { Offer, ProductDetail } from '../lib/types'
import { ProductPage } from './ProductPage'

vi.mock('../lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/api')>()),
  apiGet: vi.fn(),
}))
const mockApiGet = vi.mocked(apiGet)

const steam = { slug: 'steam', name: 'Steam' }
const playstation = { slug: 'playstation', name: 'PlayStation' }
const global = { slug: 'global', name: 'Global' }
const europe = { slug: 'europe', name: 'Europe' }

const offer = (id: number, seller: string, price: number, platform = steam, region = global, stock = 8): Offer => ({
  id,
  price_cents: price,
  stock,
  seller: { slug: seller.toLowerCase(), name: seller, rating: 4.8, completed_sales: 15230 },
  platform,
  region,
})

const eldenRing: ProductDetail = {
  id: 1,
  slug: 'elden-ring',
  name: 'ELDEN RING',
  type: 'game',
  short_description: 'Rise, Tarnished.',
  description: 'A long description.',
  cover_image_url: 'https://example.com/cover.jpg',
  screenshots: ['https://example.com/1.jpg'],
  developer: 'FromSoftware',
  publisher: 'Bandai Namco',
  release_date: '2022-02-25',
  metacritic: 94,
  genres: [{ slug: 'rpg', name: 'RPG' }],
  retail_price_cents: 5999,
  lowest_price_cents: 1999,
  discount_percent: 67,
  in_stock: true,
  parent: null,
  dlcs: [
    {
      id: 2,
      slug: 'shadow-of-the-erdtree',
      name: 'Shadow of the Erdtree',
      type: 'dlc',
      cover_image_url: null,
      lowest_price_cents: 2499,
      retail_price_cents: 3999,
      discount_percent: 38,
      platforms: ['steam'],
      in_stock: true,
    },
  ],
  offers: [
    offer(10, 'NordicKeys', 1999),
    offer(11, 'CodeCrate', 2499, steam, europe),
    offer(12, 'LootLane', 2999, playstation, global, 2),
  ],
}

const products: Record<string, ProductDetail> = {
  'elden-ring': eldenRing,
  'shadow-of-the-erdtree': {
    ...eldenRing,
    id: 2,
    slug: 'shadow-of-the-erdtree',
    name: 'Shadow of the Erdtree',
    type: 'dlc',
    parent: { slug: 'elden-ring', name: 'ELDEN RING', cover_image_url: null },
    dlcs: [],
  },
  'sold-out': { ...eldenRing, slug: 'sold-out', offers: [], lowest_price_cents: null, discount_percent: 0, in_stock: false, dlcs: [] },
}

function fakeApi(path: string) {
  if (path === '/filters') return Promise.reject(new Error('not needed'))
  const slug = path.replace('/products/', '')
  const product = products[slug]
  return product ? Promise.resolve({ data: product }) : Promise.reject(new ApiError(404, { message: 'Not found.' }))
}

function CurrentUrl() {
  const location = useLocation()
  return <p data-testid="url">{location.pathname + location.search}</p>
}

function renderProduct(url: string) {
  const router = createMemoryRouter(
    [
      {
        path: '/product/:slug',
        element: (
          <>
            <ProductPage />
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
      <AuthProvider>
        <CartProvider>
          <RouterProvider router={router} />
        </CartProvider>
      </AuthProvider>
    </QueryClientProvider>,
  )
  return userEvent.setup()
}

const offerRows = () => within(screen.getByRole('list', { name: 'Offers' })).getAllByRole('listitem')

describe('ProductPage', () => {
  beforeEach(() => {
    mockApiGet.mockReset()
    mockApiGet.mockImplementation(fakeApi as typeof apiGet)
  })

  it('shows the product, its price and every offer cheapest first', async () => {
    renderProduct('/product/elden-ring')

    expect(await screen.findByRole('heading', { name: 'ELDEN RING', level: 1 })).toBeInTheDocument()
    const panel = within(screen.getByRole('complementary', { name: 'Buy' }))
    expect(panel.getByText('Best offer')).toBeInTheDocument()
    expect(panel.getByText('€19.99')).toBeInTheDocument()
    expect(panel.getByText('NordicKeys')).toBeInTheDocument()
    expect(panel.getByRole('link', { name: 'Compare all 3 offers' })).toHaveAttribute('href', '#offers')
    expect(screen.getAllByText('€19.99')).toHaveLength(2) // buy panel + cheapest offer row
    expect(screen.getByRole('heading', { name: '3 offers' })).toBeInTheDocument()

    const facts = within(screen.getByRole('list', { name: 'Key facts' }))
    expect(facts.getByText('Activate on PlayStation, Steam')).toBeInTheDocument()
    expect(facts.getByText(/^Europe, Global/)).toBeInTheDocument()

    const rows = offerRows()
    expect(rows).toHaveLength(3)
    expect(rows[0]).toHaveTextContent('NordicKeys')
    expect(rows[1]).toHaveTextContent('CodeCrate')
    expect(rows[2]).toHaveTextContent('LootLane')
    expect(rows[0]).toHaveTextContent('Best price')
    expect(rows[2]).toHaveTextContent('Only 2 left')
    expect(screen.getByText('25 Feb 2022')).toBeInTheDocument()
  })

  it('adds the best offer from the buy panel', async () => {
    localStorage.clear()
    const user = renderProduct('/product/elden-ring')
    const panel = within(await screen.findByRole('complementary', { name: 'Buy' }))

    await user.click(panel.getByRole('button', { name: 'Add to cart' }))

    expect(await panel.findByRole('button', { name: 'Added ✓' })).toBeInTheDocument()
    expect(getGuestCart().map((line) => [line.offer_id, line.quantity])).toEqual([[10, 1]])
    localStorage.clear()
  })

  it('filters offers by platform and keeps the choice in the URL', async () => {
    const user = renderProduct('/product/elden-ring')
    const platform = within(await screen.findByRole('group', { name: 'Platform' }))

    await user.click(platform.getByRole('button', { name: 'PlayStation' }))

    expect(offerRows()).toHaveLength(1)
    expect(offerRows()[0]).toHaveTextContent('LootLane')
    expect(offerRows()[0]).toHaveTextContent('Best price')
    expect(screen.getByTestId('url')).toHaveTextContent('/product/elden-ring?platform=playstation')
  })

  it('reads the platform and region choice from the URL', async () => {
    renderProduct('/product/elden-ring?platform=steam&region=europe')

    expect(await screen.findByRole('list', { name: 'Offers' })).toBeInTheDocument()
    expect(offerRows()).toHaveLength(1)
    expect(offerRows()[0]).toHaveTextContent('CodeCrate')
  })

  it('links a DLC to its base game and a game to its DLCs', async () => {
    renderProduct('/product/shadow-of-the-erdtree')
    expect(await screen.findByRole('link', { name: 'ELDEN RING' })).toHaveAttribute('href', '/product/elden-ring')

    renderProduct('/product/elden-ring')
    expect(await screen.findByRole('heading', { name: 'DLCs and add-ons' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /Shadow of the Erdtree/ })[0]).toHaveAttribute(
      'href',
      '/product/shadow-of-the-erdtree',
    )
  })

  it('links genres to the store', async () => {
    renderProduct('/product/elden-ring')

    expect(await screen.findByRole('link', { name: 'RPG' })).toHaveAttribute('href', '/store?genre=rpg')
  })

  it('says when nobody sells it', async () => {
    renderProduct('/product/sold-out')

    expect(await screen.findByText('Out of stock')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add to cart' })).not.toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Key facts' })).not.toBeInTheDocument()
    expect(screen.getByText('No seller has keys for this product right now.')).toBeInTheDocument()
  })

  it('shows not found for an unknown product', async () => {
    renderProduct('/product/no-such-game')

    expect(await screen.findByRole('heading', { name: 'Product not found' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Browse the store' })).toHaveAttribute('href', '/store')
  })

  it('explains a server problem and loads the product on Try again', async () => {
    let down = true
    mockApiGet.mockImplementation(((path: string) =>
      down && path === '/products/elden-ring'
        ? Promise.reject(new ApiError(500, { message: 'Server Error' }))
        : fakeApi(path)) as typeof apiGet)
    const user = renderProduct('/product/elden-ring')

    expect(await screen.findByRole('heading', { name: 'Could not load this product' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong on our side.')

    down = false
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('heading', { name: 'ELDEN RING', level: 1 })).toBeInTheDocument()
  })
})

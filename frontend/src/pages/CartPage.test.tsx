import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AccountNav } from '../components/auth/AccountNav'
import { CartLink } from '../components/cart/CartLink'
import { CartNotices } from '../components/cart/CartNotices'
import { ApiError, apiGet, apiRequest } from '../lib/api'
import { AuthProvider } from '../lib/AuthProvider'
import { CartProvider } from '../lib/CartProvider'
import { summarize } from '../lib/cartContext'
import { GUEST_CART_KEY, type GuestCartLine } from '../lib/guestCart'
import type { CartLine, ProductDetail } from '../lib/types'
import { CartPage } from './CartPage'
import { LoginPage } from './LoginPage'
import { ProductPage } from './ProductPage'

vi.mock('../lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/api')>()),
  apiGet: vi.fn(),
  apiRequest: vi.fn(),
}))
const mockApiGet = vi.mocked(apiGet)
const mockApi = vi.mocked(apiRequest)

const TOKEN_KEY = 'playkeys.token'
const steam = { slug: 'steam', name: 'Steam' }
const global = { slug: 'global', name: 'Global' }

/** Offers the fake server knows: id → stock and product name. */
const catalog: Record<number, { stock: number; price: number; name: string; seller: string }> = {
  10: { stock: 8, price: 1999, name: 'ELDEN RING', seller: 'NordicKeys' },
  12: { stock: 2, price: 2999, name: 'ELDEN RING', seller: 'LootLane' },
  20: { stock: 5, price: 1500, name: 'Hades', seller: 'CodeCrate' },
  30: { stock: 0, price: 999, name: 'Hollow Knight', seller: 'PixelVault' },
}

function guestLine(offerId: number, quantity: number, name = catalog[offerId]?.name ?? 'Gone Game'): GuestCartLine {
  const offer = catalog[offerId] ?? { stock: 3, price: 500, seller: 'Old Seller' }
  return {
    offer_id: offerId,
    quantity,
    price_cents: offer.price,
    stock: offer.stock,
    product: { slug: name.toLowerCase().replaceAll(' ', '-'), name, type: 'game', cover_image_url: null },
    seller: { name: offer.seller, rating: 4.8 },
    platform: steam,
    region: global,
  }
}

const serverLine = (offerId: number, quantity: number): CartLine => {
  const line = guestLine(offerId, quantity)
  return { ...line, line_total_cents: line.price_cents * quantity, available: line.stock >= quantity }
}

const storeGuestCart = (items: GuestCartLine[]) =>
  localStorage.setItem(GUEST_CART_KEY, JSON.stringify({ version: 1, items }))
const storedGuestCart = () => JSON.parse(localStorage.getItem(GUEST_CART_KEY) ?? 'null')

const product: ProductDetail = {
  id: 1,
  slug: 'elden-ring',
  name: 'ELDEN RING',
  type: 'game',
  short_description: null,
  description: null,
  cover_image_url: null,
  screenshots: [],
  developer: null,
  publisher: null,
  release_date: null,
  metacritic: null,
  genres: [],
  retail_price_cents: 5999,
  lowest_price_cents: 1999,
  discount_percent: 67,
  in_stock: true,
  parent: null,
  dlcs: [],
  offers: [10, 12].map((id) => ({
    id,
    price_cents: catalog[id].price,
    stock: catalog[id].stock,
    seller: { slug: catalog[id].seller.toLowerCase(), name: catalog[id].seller, rating: 4.8, completed_sales: 100 },
    platform: steam,
    region: global,
  })),
}

/** In-memory version of the cart API for the logged-in user. */
let serverCart: CartLine[] = []
let failMerge = false

function fakeRequest(path: string, options: { method?: string; body?: unknown } = {}): Promise<unknown> {
  const method = options.method ?? 'GET'
  const body = (options.body ?? {}) as Record<string, unknown>
  if (path === '/auth/login') return Promise.resolve({ user: { id: 1, name: 'Demo User', email: 'demo@example.com' }, token: 't' })
  if (path === '/auth/me') return Promise.resolve({ user: { id: 1, name: 'Demo User', email: 'demo@example.com' } })
  if (path === '/cart') return Promise.resolve({ data: summarize(serverCart) })

  const item = path.match(/^\/cart\/items\/(\d+)$/)
  if (item && method === 'PUT') {
    const offerId = Number(item[1])
    const quantity = body.quantity as number
    const stock = catalog[offerId].stock
    if (quantity > stock) {
      const message = stock === 0 ? 'This offer is sold out.' : `Only ${stock} left.`
      return Promise.reject(new ApiError(422, { errors: { quantity: [message] } }))
    }
    const others = serverCart.filter((line) => line.offer_id !== offerId)
    const existing = serverCart.some((line) => line.offer_id === offerId)
    serverCart = existing
      ? serverCart.map((line) => (line.offer_id === offerId ? serverLine(offerId, quantity) : line))
      : [...others, serverLine(offerId, quantity)]
    return Promise.resolve({ data: summarize(serverCart) })
  }
  if (item && method === 'DELETE') {
    serverCart = serverCart.filter((line) => line.offer_id !== Number(item[1]))
    return Promise.resolve(null)
  }
  if (path === '/cart/merge') {
    if (failMerge) return Promise.reject(new TypeError('Failed to fetch'))
    const skipped: { offer_id: number; reason: string }[] = []
    for (const { offer_id, quantity } of body.items as { offer_id: number; quantity: number }[]) {
      const offer = catalog[offer_id]
      if (!offer) skipped.push({ offer_id, reason: 'not_found' })
      else if (offer.stock === 0) skipped.push({ offer_id, reason: 'sold_out' })
      else {
        const current = serverCart.find((line) => line.offer_id === offer_id)?.quantity ?? 0
        const merged = Math.min(Math.max(current, quantity), offer.stock, 10)
        serverCart = [...serverCart.filter((line) => line.offer_id !== offer_id), serverLine(offer_id, merged)]
      }
    }
    return Promise.resolve({ data: summarize(serverCart), skipped })
  }
  if (path === '/auth/logout') return Promise.resolve(null)
  return Promise.reject(new Error(`unexpected request ${method} ${path}`))
}

function renderApp(url: string) {
  const router = createMemoryRouter(
    [
      {
        element: (
          <>
            <CartLink />
            <AccountNav />
            <CartNotices />
            <Outlet />
          </>
        ),
        children: [
          { path: '/', element: <h1>Home</h1> },
          { path: '/store', element: <h1>Store</h1> },
          { path: '/cart', element: <CartPage /> },
          { path: '/login', element: <LoginPage /> },
          { path: '/product/:slug', element: <ProductPage /> },
        ],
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
  return { user: userEvent.setup(), router }
}

const cartLink = () => screen.getByRole('link', { name: /^Cart/ })
const offerRow = (seller: string) =>
  within(screen.getByRole('list', { name: 'Offers' }))
    .getAllByRole('listitem')
    .find((row) => row.textContent?.includes(seller))!
const cartRow = (name: string) =>
  within(screen.getByRole('list', { name: 'Cart items' }))
    .getAllByRole('listitem')
    .find((row) => row.textContent?.includes(name))!

describe('cart', () => {
  beforeEach(() => {
    localStorage.clear()
    serverCart = []
    failMerge = false
    mockApi.mockReset()
    mockApi.mockImplementation(fakeRequest as typeof apiRequest)
    mockApiGet.mockReset()
    mockApiGet.mockImplementation(((path: string) =>
      path === '/products/elden-ring'
        ? Promise.resolve({ data: product })
        : Promise.reject(new Error(`unexpected ${path}`))) as typeof apiGet)
  })
  afterEach(() => localStorage.clear())

  it('lets a guest add offers, and keeps them after a reload', async () => {
    const { user } = renderApp('/product/elden-ring')
    await screen.findByRole('heading', { name: 'ELDEN RING', level: 1 })
    expect(cartLink()).toHaveAccessibleName('Cart')

    await user.click(within(offerRow('NordicKeys')).getByRole('button', { name: 'Add to cart' }))
    expect(within(offerRow('NordicKeys')).getByRole('button', { name: 'Added ✓' })).toBeInTheDocument()
    expect(within(offerRow('NordicKeys')).getByRole('link', { name: 'View cart' })).toHaveAttribute('href', '/cart')
    expect(cartLink()).toHaveAccessibleName('Cart, 1 item')

    await user.click(within(offerRow('NordicKeys')).getByRole('button', { name: 'Added ✓' }))
    expect(cartLink()).toHaveAccessibleName('Cart, 2 items')
    expect(storedGuestCart().items).toMatchObject([{ offer_id: 10, quantity: 2, product: { name: 'ELDEN RING' } }])
    expect(mockApi).not.toHaveBeenCalled()

    cleanup() // "reload"
    renderApp('/cart')
    expect(await screen.findByRole('link', { name: 'Cart, 2 items' })).toBeInTheDocument()
    expect(cartRow('NordicKeys')).toHaveTextContent('€39.98')
  })

  it('stops at the available stock', async () => {
    const { user } = renderApp('/product/elden-ring')
    await screen.findByRole('heading', { name: 'ELDEN RING', level: 1 })
    const row = offerRow('LootLane') // 2 keys

    await user.click(within(row).getByRole('button', { name: 'Add to cart' }))
    await user.click(within(row).getByRole('button', { name: 'Added ✓' }))
    await user.click(within(row).getByRole('button', { name: 'Added ✓' }))

    expect(within(row).getByRole('status')).toHaveTextContent('All 2 available keys are in your cart.')
    expect(cartLink()).toHaveAccessibleName('Cart, 2 items')
  })

  it('changes quantities, removes lines and shows the empty cart', async () => {
    storeGuestCart([guestLine(10, 1), guestLine(20, 2)])
    const { user } = renderApp('/cart')

    expect(await screen.findByTestId('cart-total')).toHaveTextContent('€49.99')
    await user.click(screen.getByRole('button', { name: 'One more ELDEN RING' }))
    expect(screen.getByTestId('cart-total')).toHaveTextContent('€69.98')
    await user.click(screen.getByRole('button', { name: 'One less Hades' }))
    expect(screen.getByTestId('cart-total')).toHaveTextContent('€54.98')
    expect(screen.getByRole('button', { name: 'One less Hades' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Remove ELDEN RING' }))
    await user.click(screen.getByRole('button', { name: 'Remove Hades' }))

    expect(screen.getByText('Your cart is empty.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Browse the store' })).toHaveAttribute('href', '/store')
    expect(localStorage.getItem(GUEST_CART_KEY)).toBeNull()
  })

  it('shows lines that cannot be bought and leaves them out of the total', async () => {
    storeGuestCart([guestLine(10, 1), guestLine(30, 1), guestLine(12, 3)])
    renderApp('/cart')

    expect(await screen.findByTestId('cart-total')).toHaveTextContent('€19.99')
    expect(cartRow('Hollow Knight')).toHaveTextContent('Sold out')
    expect(cartRow('LootLane')).toHaveTextContent('Only 2 left. Lower the quantity to buy it.')
    expect(screen.getByText("Items that can't be bought aren't included in the total.")).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Log in to check out' })).toHaveAttribute('href', '/login?next=%2Fcheckout')
  })

  it('treats a broken stored cart as empty', async () => {
    localStorage.setItem(GUEST_CART_KEY, '{"version":1,"items":[{"offer_id":"x"}]}')
    renderApp('/cart')

    expect(await screen.findByText('Your cart is empty.')).toBeInTheDocument()
    expect(localStorage.getItem(GUEST_CART_KEY)).toBeNull()
  })

  it('merges the guest cart at login and explains what was skipped', async () => {
    serverCart = [serverLine(20, 4)]
    storeGuestCart([guestLine(10, 2), guestLine(20, 1), guestLine(30, 1), guestLine(99, 1, 'Retired Game')])
    const { user, router } = renderApp('/login?next=%2Fcart')

    await user.click(await screen.findByRole('button', { name: 'Fill in' }))
    await user.click(screen.getByRole('button', { name: 'Log in' }))

    expect(await screen.findByRole('heading', { name: 'Your cart' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/cart')
    expect(await screen.findByText('Hollow Knight is sold out and was removed from your cart.')).toBeInTheDocument()
    expect(screen.getByText('Retired Game is no longer sold and was removed from your cart.')).toBeInTheDocument()
    expect(mockApi).toHaveBeenCalledWith('/cart/merge', {
      method: 'POST',
      body: {
        items: [
          { offer_id: 10, quantity: 2 },
          { offer_id: 20, quantity: 1 },
          { offer_id: 30, quantity: 1 },
          { offer_id: 99, quantity: 1 },
        ],
      },
    })
    expect(localStorage.getItem(GUEST_CART_KEY)).toBeNull()
    expect(cartLink()).toHaveAccessibleName('Cart, 6 items') // Hades 4 (larger wins) + ELDEN RING 2
    expect(screen.getByRole('link', { name: 'Checkout' })).toHaveAttribute('href', '/checkout')

    await user.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByText(/was removed from your cart/)).not.toBeInTheDocument()
  })

  it('keeps the guest cart if the merge fails', async () => {
    failMerge = true
    storeGuestCart([guestLine(10, 1)])
    localStorage.setItem(TOKEN_KEY, 't')
    renderApp('/cart')

    await vi.waitFor(() => expect(mockApi).toHaveBeenCalledWith('/cart/merge', expect.anything()))
    expect(await screen.findByText('Your cart is empty.')).toBeInTheDocument()
    expect(storedGuestCart().items).toHaveLength(1)
  })

  it('uses the account cart when logged in and shows server errors', async () => {
    localStorage.setItem(TOKEN_KEY, 't')
    serverCart = [serverLine(12, 2)]
    const { user } = renderApp('/cart')

    expect(await screen.findByTestId('cart-total')).toHaveTextContent('€59.98')
    expect(screen.getByRole('button', { name: 'One more ELDEN RING' })).toBeDisabled() // at stock

    catalog[12].stock = 1 // someone else bought one
    try {
      await user.click(screen.getByRole('button', { name: 'One less ELDEN RING' }))
      expect(mockApi).toHaveBeenCalledWith('/cart/items/12', { method: 'PUT', body: { quantity: 1 } })
      expect(screen.getByTestId('cart-total')).toHaveTextContent('€29.99')

      await user.click(screen.getByRole('button', { name: 'Remove ELDEN RING' }))
      expect(await screen.findByText('Your cart is empty.')).toBeInTheDocument()
      expect(mockApi).toHaveBeenCalledWith('/cart/items/12', { method: 'DELETE' })
    } finally {
      catalog[12].stock = 2
    }
  })

  it('shows the server message when adding fails', async () => {
    localStorage.setItem(TOKEN_KEY, 't')
    serverCart = []
    catalog[10].stock = 0 // sold out since the product page loaded
    try {
      const { user } = renderApp('/product/elden-ring')
      await screen.findByRole('heading', { name: 'ELDEN RING', level: 1 })
      const row = offerRow('NordicKeys')
      await vi.waitFor(() => expect(within(row).getByRole('button', { name: 'Add to cart' })).toBeEnabled())

      await user.click(within(row).getByRole('button', { name: 'Add to cart' }))

      expect(await within(row).findByText('This offer is sold out.')).toBeInTheDocument()
    } finally {
      catalog[10].stock = 8
    }
  })

  it('explains when the account cart cannot be loaded', async () => {
    localStorage.setItem(TOKEN_KEY, 't')
    mockApi.mockImplementation(((path: string, options?: { method?: string; body?: unknown }) =>
      path === '/cart' ? Promise.reject(new ApiError(503, null)) : fakeRequest(path, options)) as typeof apiRequest)
    renderApp('/cart')

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("Couldn't load your cart.")
    expect(within(alert).getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})

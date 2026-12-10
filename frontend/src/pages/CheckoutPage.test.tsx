import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider, useParams } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RequireAuth } from '../components/auth/RequireAuth'
import { ApiError, apiRequest } from '../lib/api'
import { AuthProvider } from '../lib/AuthProvider'
import { CartProvider } from '../lib/CartProvider'
import { summarize } from '../lib/cartContext'
import type { CartLine, Order } from '../lib/types'
import { CheckoutPage } from './CheckoutPage'

vi.mock('../lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/api')>()),
  apiRequest: vi.fn(),
}))
const mockApi = vi.mocked(apiRequest)

const TOKEN_KEY = 'playkeys.token'

const line = (offerId: number, name: string, price: number, quantity = 1, stock = 5): CartLine => ({
  offer_id: offerId,
  quantity,
  price_cents: price,
  line_total_cents: price * quantity,
  stock,
  available: stock >= quantity,
  product: { slug: name.toLowerCase().replaceAll(' ', '-'), name, type: 'game', cover_image_url: null },
  seller: { name: 'NordicKeys', rating: 4.8 },
  platform: { slug: 'steam', name: 'Steam' },
  region: { slug: 'global', name: 'Global' },
})

const order = (id: number, status: Order['status']): Order => ({
  id,
  status,
  total_cents: 3499,
  created_at: '2026-12-10T10:00:00+00:00',
  expires_at: null,
  paid_at: null,
  items: [],
})

type Handler = (body: Record<string, unknown>, headers: Record<string, string>) => Promise<unknown>

let cart: CartLine[]
let onCheckout: Handler
let onPay: Handler

function fakeRequest(path: string, options: { method?: string; body?: unknown; headers?: Record<string, string> } = {}) {
  const body = (options.body ?? {}) as Record<string, unknown>
  if (path === '/auth/me') return Promise.resolve({ user: { id: 1, name: 'Demo User', email: 'demo@example.com' } })
  if (path === '/cart') return Promise.resolve({ data: summarize(cart) })
  if (path === '/checkout') return onCheckout(body, options.headers ?? {})
  if (/^\/orders\/\d+\/pay$/.test(path)) return onPay(body, options.headers ?? {})
  return Promise.reject(new Error(`unexpected request ${path}`))
}

function OrderStub() {
  return <h1>Order {useParams().id}</h1>
}

function renderCheckout({ loggedIn = true } = {}) {
  if (loggedIn) localStorage.setItem(TOKEN_KEY, 't')
  const router = createMemoryRouter(
    [
      {
        path: '/checkout',
        element: (
          <RequireAuth>
            <CheckoutPage />
          </RequireAuth>
        ),
      },
      { path: '/orders/:id', element: <OrderStub /> },
      { path: '/login', element: <h1>Log in</h1> },
      { path: '/cart', element: <h1>Cart</h1> },
      { path: '/store', element: <h1>Store</h1> },
    ],
    { initialEntries: ['/checkout'] },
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

const calls = (path: string | RegExp) =>
  mockApi.mock.calls.filter(([p]) => (typeof path === 'string' ? p === path : path.test(p)))
const checkoutKeys = () => calls('/checkout').map(([, options]) => options?.headers?.['Idempotency-Key'])
const payButton = () => screen.getByRole('button', { name: /^Pay / })

describe('checkout', () => {
  beforeEach(() => {
    localStorage.clear()
    cart = [line(10, 'ELDEN RING', 1999), line(20, 'Hades', 750, 2)]
    onCheckout = () => Promise.resolve({ data: order(7, 'pending') })
    onPay = () => Promise.resolve({ data: order(7, 'fulfilled') })
    mockApi.mockReset()
    mockApi.mockImplementation(fakeRequest as typeof apiRequest)
  })

  it('sends guests to log in first', async () => {
    const { router } = renderCheckout({ loggedIn: false })

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument()
    expect(router.state.location.search).toBe('?next=%2Fcheckout')
  })

  it('shows the order to review, the total and the test payment choice', async () => {
    renderCheckout()

    const review = await screen.findByRole('list', { name: 'Order review' })
    expect(within(review).getAllByRole('listitem')).toHaveLength(2)
    expect(within(review).getByText('2 × €7.50')).toBeInTheDocument()
    expect(screen.getByTestId('checkout-total')).toHaveTextContent('€34.99')
    expect(screen.getByText('Test mode')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Payment succeeds/ })).toBeChecked()
    expect(payButton()).toHaveTextContent('Pay €34.99')
  })

  it('checks out, pays and opens the order', async () => {
    const { user, router } = renderCheckout()
    await user.click(await screen.findByRole('button', { name: 'Pay €34.99' }))

    expect(await screen.findByRole('heading', { name: 'Order 7' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/orders/7')
    expect(calls('/checkout')).toHaveLength(1)
    const [, options] = calls('/checkout')[0]
    expect(options?.body).toEqual({
      items: [
        { offer_id: 10, quantity: 1, price_cents: 1999 },
        { offer_id: 20, quantity: 2, price_cents: 750 },
      ],
    })
    expect(options?.headers?.['Idempotency-Key']).toMatch(/^[A-Za-z0-9-]{16,}$/)
    expect(mockApi).toHaveBeenCalledWith('/orders/7/pay', { method: 'POST', body: { payment_method: 'test_success' } })
    await vi.waitFor(() => expect(calls('/cart').length).toBeGreaterThan(1)) // cart reloaded
  })

  it('sends one checkout for a double click', async () => {
    let finish: (value: unknown) => void = () => {}
    onCheckout = () => new Promise((resolve) => (finish = resolve))
    const { user } = renderCheckout()
    const button = await screen.findByRole('button', { name: 'Pay €34.99' })

    await user.dblClick(button)
    expect(screen.getByRole('button', { name: 'Processing…' })).toBeDisabled()
    finish({ data: order(7, 'pending') })

    expect(await screen.findByRole('heading', { name: 'Order 7' })).toBeInTheDocument()
    expect(calls('/checkout')).toHaveLength(1)
    expect(calls(/\/pay$/)).toHaveLength(1)
  })

  it('explains a declined payment and tries again with a new attempt', async () => {
    onPay = (body) =>
      body.payment_method === 'test_card_declined'
        ? Promise.reject(new ApiError(402, { message: 'Your card was declined.', code: 'card_declined' }))
        : Promise.resolve({ data: order(8, 'fulfilled') })
    const { user } = renderCheckout()

    await user.click(await screen.findByRole('radio', { name: /Card declined/ }))
    await user.click(payButton())
    expect(await screen.findByRole('alert')).toHaveTextContent('Your card was declined. No money was taken.')
    expect(screen.getByRole('list', { name: 'Order review' })).toBeInTheDocument() // cart kept

    await user.click(screen.getByRole('radio', { name: /Payment succeeds/ }))
    await user.click(payButton())
    expect(await screen.findByRole('heading', { name: 'Order 8' })).toBeInTheDocument()
    const [first, second] = checkoutKeys()
    expect(first).not.toBe(second)
  })

  it('lists what changed, shows the updated cart and starts a new attempt', async () => {
    onCheckout = () => {
      onCheckout = () => Promise.resolve({ data: order(9, 'pending') })
      cart = [line(10, 'ELDEN RING', 2199), line(20, 'Hades', 750, 2, 1)]
      return Promise.reject(
        new ApiError(409, {
          message: 'Your cart changed. Please review it and try again.',
          changes: [
            { type: 'price_changed', offer_id: 10, product_name: 'ELDEN RING', old_price_cents: 1999, new_price_cents: 2199 },
            { type: 'out_of_stock', offer_id: 20, product_name: 'Hades', requested: 2, available: 1 },
          ],
          cart: summarize(cart),
        }),
      )
    }
    const { user } = renderCheckout()
    await user.click(await screen.findByRole('button', { name: 'Pay €34.99' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('ELDEN RING: price changed from €19.99 to €21.99')
    expect(alert).toHaveTextContent('Hades: only 1 key left (you had 2)')
    expect(screen.getByTestId('checkout-total')).toHaveTextContent('€21.99')
    expect(screen.queryByRole('button', { name: /^Pay / })).not.toBeInTheDocument()
    expect(screen.getByText(/Fix the items marked in your cart first/)).toBeInTheDocument()
  })

  it('pays the new price with a new attempt after reviewing a price change', async () => {
    onPay = () => Promise.resolve({ data: order(12, 'fulfilled') })
    onCheckout = () => {
      onCheckout = () => Promise.resolve({ data: order(12, 'pending') })
      cart = [line(10, 'ELDEN RING', 2199), line(20, 'Hades', 750, 2)]
      return Promise.reject(
        new ApiError(409, {
          message: 'Your cart changed. Please review it and try again.',
          changes: [{ type: 'price_changed', offer_id: 10, product_name: 'ELDEN RING', old_price_cents: 1999, new_price_cents: 2199 }],
          cart: summarize(cart),
        }),
      )
    }
    const { user } = renderCheckout()
    await user.click(await screen.findByRole('button', { name: 'Pay €34.99' }))

    await user.click(await screen.findByRole('button', { name: 'Pay €36.99' }))

    expect(await screen.findByRole('heading', { name: 'Order 12' })).toBeInTheDocument()
    const [first, second] = checkoutKeys()
    expect(first).not.toBe(second)
    expect(calls('/checkout')[1][1]?.body).toEqual({
      items: [
        { offer_id: 10, quantity: 1, price_cents: 2199 },
        { offer_id: 20, quantity: 2, price_cents: 750 },
      ],
    })
  })

  it('starts a new attempt after the hold expired', async () => {
    onPay = () => {
      onPay = () => Promise.resolve({ data: order(11, 'fulfilled') })
      return Promise.reject(new ApiError(409, { message: 'Your reservation expired. Please check out again.', code: 'expired' }))
    }
    const { user } = renderCheckout()
    await user.click(await screen.findByRole('button', { name: 'Pay €34.99' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Your reservation expired. Please check out again.')
    await user.click(payButton())
    expect(await screen.findByRole('heading', { name: 'Order 11' })).toBeInTheDocument()
    const [first, second] = checkoutKeys()
    expect(first).not.toBe(second)
  })

  it('retries with the same attempt after a network error', async () => {
    onPay = () => {
      onPay = () => Promise.resolve({ data: order(7, 'fulfilled') })
      return Promise.reject(new TypeError('Failed to fetch'))
    }
    const { user } = renderCheckout()
    await user.click(await screen.findByRole('button', { name: 'Pay €34.99' }))

    expect(await screen.findByRole('alert')).toHaveTextContent("Can't reach the server. Check your connection and try again.")
    await user.click(payButton())
    expect(await screen.findByRole('heading', { name: 'Order 7' })).toBeInTheDocument()
    const [first, second] = checkoutKeys()
    expect(second).toBe(first) // the server returns the same order
  })

  it('does not offer to pay while an item cannot be bought', async () => {
    cart = [line(10, 'ELDEN RING', 1999), line(30, 'Hollow Knight', 999, 1, 0)]
    renderCheckout()

    expect(await screen.findByText('Sold out')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Pay / })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to cart' })).toHaveAttribute('href', '/cart')
  })

  it('says when the cart is empty', async () => {
    cart = []
    renderCheckout()

    expect(await screen.findByText('Your cart is empty.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Browse the store' })).toHaveAttribute('href', '/store')
  })

  it('explains when the cart cannot be loaded', async () => {
    mockApi.mockImplementation(((path: string, options?: object) =>
      path === '/cart' ? Promise.reject(new ApiError(503, null)) : fakeRequest(path, options)) as typeof apiRequest)
    renderCheckout()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("Couldn't load your cart.")
    expect(screen.queryByRole('button', { name: /^Pay/ })).not.toBeInTheDocument()
  })
})

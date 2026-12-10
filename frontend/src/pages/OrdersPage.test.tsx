import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AccountNav } from '../components/auth/AccountNav'
import { RequireAuth } from '../components/auth/RequireAuth'
import { ApiError, apiRequest } from '../lib/api'
import { AuthProvider } from '../lib/AuthProvider'
import type { Order, OrderSummary } from '../lib/types'
import { OrderPage } from './OrderPage'
import { OrdersPage } from './OrdersPage'

vi.mock('../lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/api')>()),
  apiRequest: vi.fn(),
}))
const mockApi = vi.mocked(apiRequest)

const summary = (id: number, status: OrderSummary['status'], extra: Partial<OrderSummary> = {}): OrderSummary => ({
  id,
  status,
  total_cents: 3998,
  created_at: '2026-12-10T10:00:00+00:00',
  paid_at: status === 'fulfilled' ? '2026-12-10T10:01:00+00:00' : null,
  key_count: 2,
  product_names: ['ELDEN RING'],
  more_products: 0,
  cover_image_url: null,
  ...extra,
})

const paidOrder: Order = {
  id: 7,
  status: 'fulfilled',
  total_cents: 4997,
  created_at: '2026-12-10T10:00:00+00:00',
  expires_at: null,
  paid_at: '2026-12-10T10:01:00+00:00',
  items: [
    {
      id: 1,
      offer_id: 10,
      product: { name: 'ELDEN RING', slug: 'elden-ring', cover_image_url: null },
      seller_name: 'NordicKeys',
      platform_name: 'Steam',
      region_name: 'Global',
      unit_price_cents: 1999,
      quantity: 2,
      line_total_cents: 3998,
      keys: [
        { id: 100, code: 'AAAAA-11111-BBBBB' },
        { id: 101, code: 'CCCCC-22222-DDDDD' },
      ],
    },
    {
      id: 2,
      offer_id: null,
      product: { name: 'Retired Game', slug: null, cover_image_url: null },
      seller_name: 'CodeCrate',
      platform_name: 'Steam',
      region_name: 'Europe',
      unit_price_cents: 999,
      quantity: 1,
      line_total_cents: 999,
      keys: [{ id: 102, code: 'EEEEE-33333-FFFFF' }],
    },
  ],
}

let orders: Record<string, Order | ApiError>
let history: OrderSummary[]

function fakeRequest(path: string) {
  if (path === '/auth/me') return Promise.resolve({ user: { id: 1, name: 'Demo User', email: 'demo@example.com' } })
  if (path === '/auth/logout') return Promise.resolve(null)
  const list = path.match(/^\/orders\?page=(\d+)$/)
  if (list) {
    const page = Number(list[1])
    return Promise.resolve({
      data: history.slice((page - 1) * 10, page * 10),
      meta: { current_page: page, last_page: Math.max(1, Math.ceil(history.length / 10)), total: history.length },
    })
  }
  const one = path.match(/^\/orders\/(\d+)$/)
  if (one) {
    const found = orders[one[1]] ?? new ApiError(404, { message: 'Not found.' })
    return found instanceof ApiError ? Promise.reject(found) : Promise.resolve({ data: found })
  }
  return Promise.reject(new Error(`unexpected request ${path}`))
}

function renderApp(url: string, state?: unknown) {
  localStorage.setItem('playkeys.token', 't')
  const router = createMemoryRouter(
    [
      {
        element: (
          <>
            <AccountNav />
            <Outlet />
          </>
        ),
        children: [
          { path: '/', element: <h1>Home</h1> },
          { path: '/cart', element: <h1>Cart</h1> },
          { path: '/orders', element: <RequireAuth><OrdersPage /></RequireAuth> },
          { path: '/orders/:id', element: <RequireAuth><OrderPage /></RequireAuth> },
        ],
      },
    ],
    { initialEntries: [state ? { pathname: url, state } : url] },
  )
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  )
  return { user: userEvent.setup(), router, queryClient }
}

describe('orders', () => {
  beforeEach(() => {
    localStorage.clear()
    history = [
      summary(9, 'pending', { product_names: ['Celeste', 'Hades', 'Hollow Knight'], more_products: 2, key_count: 5 }),
      summary(8, 'failed'),
      summary(7, 'fulfilled'),
      summary(6, 'expired', { key_count: 1 }),
    ]
    orders = { 7: paidOrder }
    mockApi.mockReset()
    mockApi.mockImplementation(fakeRequest as typeof apiRequest)
  })

  it('lists orders with their status and links to each', async () => {
    renderApp('/orders')

    const rows = within(await screen.findByRole('list', { name: 'Orders' })).getAllByRole('listitem')
    expect(rows).toHaveLength(4)
    expect(rows[0]).toHaveTextContent('Order #9')
    expect(rows[0]).toHaveTextContent('Awaiting payment')
    expect(rows[0]).toHaveTextContent('Celeste, Hades, Hollow Knight + 2 more')
    expect(rows[0]).toHaveTextContent('5 keys')
    expect(rows[1]).toHaveTextContent('Payment failed')
    expect(rows[2]).toHaveTextContent('Paid')
    expect(rows[2]).toHaveTextContent('€39.98')
    expect(rows[3]).toHaveTextContent('Expired')
    expect(rows[3]).toHaveTextContent('1 key')
    expect(within(rows[2]).getByRole('link')).toHaveAttribute('href', '/orders/7')
    expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument()
  })

  it('pages through a long history', async () => {
    history = Array.from({ length: 12 }, (_, i) => summary(100 - i, 'fulfilled'))
    const { user } = renderApp('/orders')

    expect(within(await screen.findByRole('list', { name: 'Orders' })).getAllByRole('listitem')).toHaveLength(10)
    await user.click(screen.getByRole('link', { name: 'Page 2' }))

    expect(await screen.findByText('Order #89')).toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'Orders' })).getAllByRole('listitem')).toHaveLength(2)
    expect(mockApi).toHaveBeenCalledWith('/orders?page=2', expect.anything())
  })

  it('says when there are no orders yet', async () => {
    history = []
    renderApp('/orders')

    expect(await screen.findByText('No orders yet.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Browse the store' })).toHaveAttribute('href', '/store')
  })

  it('keeps keys hidden until revealed, then copies them', async () => {
    const { user } = renderApp('/orders/7')

    expect(await screen.findByRole('heading', { name: /Order #7/ })).toHaveTextContent('Paid')
    expect(screen.queryByText('AAAAA-11111-BBBBB')).not.toBeInTheDocument()
    expect(screen.getByLabelText('key 1 for ELDEN RING, hidden')).toHaveTextContent('•••••-•••••-•••••')
    expect(screen.queryByText('Payment successful. Your keys are ready.')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Reveal key 1 for ELDEN RING' }))
    expect(screen.getByLabelText('key 1 for ELDEN RING')).toHaveTextContent('AAAAA-11111-BBBBB')
    expect(screen.queryByText('CCCCC-22222-DDDDD')).not.toBeInTheDocument() // only the one revealed

    await user.click(screen.getByRole('button', { name: 'Copy key 1 for ELDEN RING' }))
    expect(screen.getByRole('button', { name: 'Copied ✓' })).toBeInTheDocument()
    expect(await navigator.clipboard.readText()).toBe('AAAAA-11111-BBBBB')

    // A product that no longer exists is shown without a link.
    expect(screen.getByText('Retired Game').closest('a')).toBeNull()
    expect(screen.getByRole('link', { name: 'ELDEN RING' })).toHaveAttribute('href', '/product/elden-ring')
    expect(screen.getByLabelText('key for Retired Game, hidden')).toBeInTheDocument()
  })

  it("says Couldn't copy when the clipboard refuses", async () => {
    const { user } = renderApp('/orders/7')
    await user.click(await screen.findByRole('button', { name: 'Reveal key 1 for ELDEN RING' }))
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new DOMException('Denied', 'NotAllowedError'))

    await user.click(screen.getByRole('button', { name: 'Copy key 1 for ELDEN RING' }))

    expect(screen.getByRole('button', { name: "Couldn't copy" })).toBeInTheDocument()
    expect(screen.getByText("Couldn't copy the key. Select it and copy it by hand.")).toBeInTheDocument()
  })

  it("says Couldn't copy when there is no clipboard at all", async () => {
    const { user } = renderApp('/orders/7')
    await user.click(await screen.findByRole('button', { name: 'Reveal key 1 for ELDEN RING' }))
    const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true })
    try {
      await user.click(screen.getByRole('button', { name: 'Copy key 1 for ELDEN RING' }))
      expect(screen.getByRole('button', { name: "Couldn't copy" })).toBeInTheDocument()
    } finally {
      if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard)
    }
  })

  it('welcomes the buyer straight after payment', async () => {
    renderApp('/orders/7', { justPaid: true })

    expect(await screen.findByText('Payment successful. Your keys are ready.')).toBeInTheDocument()
  })

  it.each([
    ['failed', 'Payment failed. No money was taken. Your items are still in your cart.', '/cart'],
    ['expired', 'This order expired before it was paid. Your items are still in your cart.', '/cart'],
  ] as const)('explains a %s order and has no keys', async (status, text, link) => {
    orders = { 8: { ...paidOrder, id: 8, status, paid_at: null, items: paidOrder.items.map(({ keys: _keys, ...item }) => item) } }
    renderApp('/orders/8', { justPaid: true })

    expect(await screen.findByText(text)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to cart' })).toHaveAttribute('href', link)
    expect(screen.queryByRole('button', { name: /Reveal/ })).not.toBeInTheDocument()
    expect(screen.queryByText('Payment successful. Your keys are ready.')).not.toBeInTheDocument()
  })

  it.each([403, 404])('shows "Order not found" for a %s', async (status) => {
    orders = { 5: new ApiError(status, { message: 'Nope.' }) }
    renderApp('/orders/5')

    expect(await screen.findByRole('heading', { name: 'Order not found' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'See your orders' })).toHaveAttribute('href', '/orders')
  })

  it('has an Orders link in the header and forgets orders on logout', async () => {
    const { user, queryClient } = renderApp('/orders/7')
    await screen.findByRole('heading', { name: /Order #7/ })
    const nav = within(screen.getByRole('navigation', { name: 'Account' }))
    expect(nav.getByRole('link', { name: 'Orders' })).toHaveAttribute('href', '/orders')
    expect(queryClient.getQueryData(['order', '7'])).toBeDefined()

    await user.click(nav.getByRole('button', { name: 'Log out' }))

    expect(await screen.findByRole('heading', { name: 'Home' })).toBeInTheDocument()
    expect(queryClient.getQueryData(['order', '7'])).toBeUndefined()
    expect(queryClient.getQueriesData({ queryKey: ['orders'] })).toHaveLength(0)
  })

  it('explains a failed order list and loads it on Try again', async () => {
    let down = true
    mockApi.mockImplementation(((path: string) =>
      down && path.startsWith('/orders?') ? Promise.reject(new TypeError('Failed to fetch')) : fakeRequest(path)) as typeof apiRequest)
    const { user } = renderApp('/orders')

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("Couldn't load your orders. Can't reach the server.")

    down = false
    await user.click(within(alert).getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('list', { name: 'Orders' })).toBeInTheDocument()
  })

  it('says the order is safe when only its page fails', async () => {
    orders['7'] = new ApiError(500, { message: 'Server Error' })
    renderApp('/orders/7')

    expect(await screen.findByRole('heading', { name: "Couldn't load this order" })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Your order is safe; only this page didn\'t load.')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})

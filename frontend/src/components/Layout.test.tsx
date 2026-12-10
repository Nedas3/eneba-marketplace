import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { apiRequest } from '../lib/api'
import { AuthProvider } from '../lib/AuthProvider'
import { CartProvider } from '../lib/CartProvider'
import { Layout } from './Layout'

vi.mock('../lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/api')>()),
  apiRequest: vi.fn(),
}))
vi.mocked(apiRequest).mockRejectedValue(new Error('not needed'))

function renderLayout() {
  const router = createMemoryRouter([{ element: <Layout />, children: [{ path: '/', element: <h1>Page</h1> }] }])
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthProvider>
        <CartProvider>
          <RouterProvider router={router} />
        </CartProvider>
      </AuthProvider>
    </QueryClientProvider>,
  )
}

describe('Layout', () => {
  it('starts with a skip link to the page content', () => {
    renderLayout()

    const first = screen.getAllByRole('link')[0]
    expect(first).toHaveTextContent('Skip to content')
    expect(first).toHaveAttribute('href', '#main')
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main')
  })

  it('has store and account links in the footer, and the demo note', () => {
    renderLayout()

    const footer = within(screen.getByRole('contentinfo'))
    const store = within(footer.getByRole('navigation', { name: 'Store links' }))
    expect(store.getByRole('link', { name: 'Gift cards' })).toHaveAttribute('href', '/store?type=gift_card')
    const account = within(footer.getByRole('navigation', { name: 'Your account links' }))
    expect(account.getByRole('link', { name: 'Orders' })).toHaveAttribute('href', '/orders')
    expect(footer.getByText(/not affiliated with Eneba, no real payments or keys/)).toBeInTheDocument()
  })
})

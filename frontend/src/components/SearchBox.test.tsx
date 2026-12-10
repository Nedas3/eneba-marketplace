import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { apiGet } from '../lib/api'
import type { SearchSuggestion } from '../lib/types'
import { SearchBox, SUGGEST_DELAY_MS } from './SearchBox'

// Fake API: no backend needed.
vi.mock('../lib/api', () => ({ apiGet: vi.fn() }))
const mockApiGet = vi.mocked(apiGet)

const witcher: SearchSuggestion[] = [
  { slug: 'the-witcher-3', name: 'The Witcher 3: Wild Hunt', type: 'game', cover_image_url: null, lowest_price_cents: 899 },
  { slug: 'the-witcher-2', name: 'The Witcher 2', type: 'game', cover_image_url: null, lowest_price_cents: null },
]

function fakeApi(path: string) {
  if (path.startsWith('/search/suggest')) {
    const q = new URLSearchParams(path.split('?')[1]).get('q')
    return Promise.resolve({ data: q === 'witcher' ? witcher : [] })
  }
  return Promise.reject(new Error(`unexpected request ${path}`))
}

function suggestCalls() {
  return mockApiGet.mock.calls.filter(([path]) => path.startsWith('/search/suggest')).map(([path]) => path)
}

/** Shows where navigation went, so tests can assert on it. */
function CurrentUrl() {
  const location = useLocation()
  return <p>Now at {location.pathname + location.search}</p>
}

function renderSearch(url = '/') {
  const router = createMemoryRouter(
    [
      { path: '/', element: <SearchBox /> },
      {
        path: '/store',
        element: (
          <>
            <SearchBox />
            <CurrentUrl />
          </>
        ),
      },
      { path: '*', element: <CurrentUrl /> },
    ],
    { initialEntries: [url] },
  )
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return { user: userEvent.setup(), input: screen.getByRole('combobox', { name: 'Search products' }) }
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

describe('SearchBox', () => {
  beforeEach(() => {
    mockApiGet.mockReset()
    mockApiGet.mockImplementation(fakeApi as typeof apiGet)
  })

  it('asks the API once, after typing stops, and lists the matches', async () => {
    const { user, input } = renderSearch()

    await user.type(input, 'witcher')

    expect(await screen.findByRole('option', { name: /The Witcher 3: Wild Hunt/ })).toHaveTextContent('€8.99')
    expect(screen.getByRole('option', { name: /The Witcher 2/ })).toHaveTextContent('Out of stock')
    expect(screen.getByRole('option', { name: /See all results for “witcher”/ })).toBeInTheDocument()
    expect(suggestCalls()).toEqual(['/search/suggest?q=witcher'])
  })

  it('does not search for a single character', async () => {
    const { user, input } = renderSearch()

    await user.type(input, 'w')
    await pause(SUGGEST_DELAY_MS + 150)

    expect(suggestCalls()).toEqual([])
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('opens the highlighted product with arrow keys and Enter', async () => {
    const { user, input } = renderSearch()
    await user.type(input, 'witcher')
    await screen.findByRole('listbox')

    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowUp}')
    expect(screen.getByRole('option', { name: /The Witcher 3/ })).toHaveAttribute('aria-selected', 'true')

    await user.keyboard('{Enter}')
    expect(await screen.findByText('Now at /product/the-witcher-3')).toBeInTheDocument()
  })

  it('wraps the highlight around the list', async () => {
    const { user, input } = renderSearch()
    await user.type(input, 'witcher')
    await screen.findByRole('listbox')
    const seeAll = screen.getByRole('option', { name: /See all results/ })

    await user.keyboard('{ArrowUp}') // from no highlight up to the last row
    expect(seeAll).toHaveAttribute('aria-selected', 'true')

    await user.keyboard('{ArrowDown}') // past the last row back to the first
    expect(screen.getByRole('option', { name: /The Witcher 3/ })).toHaveAttribute('aria-selected', 'true')

    await user.keyboard('{ArrowUp}{Enter}') // Enter on "See all results"
    expect(await screen.findByText('Now at /store?q=witcher')).toBeInTheDocument()
  })

  it('goes to all results when Enter is pressed without a highlight', async () => {
    const { user, input } = renderSearch()

    await user.type(input, 'witcher{Enter}')

    expect(await screen.findByText('Now at /store?q=witcher')).toBeInTheDocument()
  })

  it('closes the list with Escape', async () => {
    const { user, input } = renderSearch()
    await user.type(input, 'witcher')
    await screen.findByRole('listbox')

    await user.keyboard('{Escape}')

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(input).toHaveAttribute('aria-expanded', 'false')
  })

  it('shows the current search on the results page', () => {
    const { input } = renderSearch('/store?q=elden%20ring')

    expect(input).toHaveValue('elden ring')
  })

  it('says so when nothing matches', async () => {
    const { user, input } = renderSearch()

    await user.type(input, 'qwxz')

    await waitFor(() => expect(screen.getByText(/No matches, press Enter/)).toBeInTheDocument())
    expect(screen.queryByRole('option')).not.toBeInTheDocument()
  })

  it('says when suggestions fail instead of showing nothing', async () => {
    mockApiGet.mockImplementation((() => Promise.reject(new TypeError('Failed to fetch'))) as typeof apiGet)
    const { user, input } = renderSearch()

    await user.type(input, 'witcher')

    expect(await screen.findByRole('listbox')).toHaveTextContent(/press Enter/)
  })
})

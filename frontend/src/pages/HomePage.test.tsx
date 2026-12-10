import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, apiGet } from '../lib/api'
import { OFFLINE_MESSAGE, SERVER_PROBLEM_MESSAGE } from '../lib/errors'
import type { Banner, HomepageBlock } from '../lib/homepage'
import type { ProductListItem } from '../lib/types'
import { HomePage } from './HomePage'

vi.mock('../lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/api')>()),
  apiGet: vi.fn(),
}))
const mockApiGet = vi.mocked(apiGet)

const block = (id: number, type: string, title: string): HomepageBlock => ({
  id,
  type,
  title,
  endpoint: type === 'banners' ? '/api/blocks/banners' : `/api/blocks/${type}?limit=12`,
})

const banners: Banner[] = ['Rust', 'Palworld', 'Black Myth: Wukong'].map((title, i) => ({
  id: i + 1,
  title,
  subtitle: `About ${title}`,
  image_url: `https://example.com/${i}.jpg`,
  link_url: `/product/${title.toLowerCase().replaceAll(/\W+/g, '-')}`,
}))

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

let layout: HomepageBlock[] = []
let failing: string[] = []
let layoutResult: 'ok' | 'pending' | 'server-error' = 'ok'

const blockData: Record<string, unknown[]> = {
  '/blocks/banners': banners,
  '/blocks/bestsellers?limit=12': [product(1, 'Rust'), product(2, 'Palworld')],
  '/blocks/deals?limit=12': [product(3, 'Satisfactory')],
  '/blocks/new-releases?limit=12': [],
}

function fakeApi(path: string) {
  if (path === '/homepage') {
    if (layoutResult === 'pending') return new Promise(() => {})
    if (layoutResult === 'server-error') return Promise.reject(new ApiError(503, { message: 'Down' }))
    return Promise.resolve({ data: layout })
  }
  if (failing.includes(path)) return Promise.reject(new TypeError('Failed to fetch'))
  if (path in blockData) return Promise.resolve({ data: blockData[path] })
  return Promise.reject(new Error(`unexpected request ${path}`))
}

const requested = () => mockApiGet.mock.calls.map(([path]) => path)

function renderHome() {
  const router = createMemoryRouter([{ path: '/', element: <HomePage /> }])
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return userEvent.setup()
}

/** Waits until the block titles, in page order, are exactly these (the banner title is a screen-reader heading). */
async function expectBlockTitles(titles: string[]) {
  await waitFor(() =>
    expect(screen.queryAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual(titles),
  )
}

describe('HomePage', () => {
  beforeEach(() => {
    mockApiGet.mockReset()
    mockApiGet.mockImplementation(fakeApi as typeof apiGet)
    layout = [block(1, 'banners', 'Featured'), block(2, 'bestsellers', 'Bestsellers'), block(3, 'deals', 'Top deals')]
    failing = []
    layoutResult = 'ok'
  })

  it('shows the blocks in the order the layout gives, each from its own endpoint', async () => {
    renderHome()

    await expectBlockTitles(['Featured', 'Bestsellers', 'Top deals'])
    expect(await screen.findByText('Satisfactory')).toBeInTheDocument()
    expect(requested()).toEqual(
      expect.arrayContaining(['/homepage', '/blocks/banners', '/blocks/bestsellers?limit=12', '/blocks/deals?limit=12']),
    )
  })

  it('follows a reordered layout without any code change', async () => {
    layout = [block(3, 'deals', 'Top deals'), block(2, 'bestsellers', 'Bestsellers')]
    renderHome()

    await expectBlockTitles(['Top deals', 'Bestsellers'])
    expect(requested()).not.toContain('/blocks/banners')
  })

  it('keeps the page working when one block fails', async () => {
    failing = ['/blocks/deals?limit=12']
    renderHome()

    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load Top deals")
    expect(screen.getByRole('alert')).toHaveTextContent(OFFLINE_MESSAGE)
    expect(await screen.findAllByText('Palworld')).not.toHaveLength(0)
  })

  it('skips empty blocks and block types it does not know', async () => {
    layout = [block(2, 'bestsellers', 'Bestsellers'), block(4, 'new-releases', 'New releases'), block(9, 'mystery', 'Mystery')]
    renderHome()

    await expectBlockTitles(['Bestsellers']) // the empty New releases row removes itself
    expect(requested().some((path) => path.includes('mystery'))).toBe(false)
  })

  it('says it is loading while the layout is on its way', () => {
    layoutResult = 'pending'
    renderHome()

    expect(screen.getByRole('status')).toHaveTextContent('Loading…')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('explains a failed layout and loads it on Try again', async () => {
    layoutResult = 'server-error'
    renderHome()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(`Couldn't load the homepage. ${SERVER_PROBLEM_MESSAGE}`)

    layoutResult = 'ok'
    await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }))

    await expectBlockTitles(['Featured', 'Bestsellers', 'Top deals'])
  })

  it.each([
    ['has no blocks', []],
    ['has only empty blocks', [block(4, 'new-releases', 'New releases')]],
  ])('points to the store when the layout %s', async (_, blocks) => {
    layout = blocks as HomepageBlock[]
    renderHome()

    expect(await screen.findByText(/nothing on the homepage right now/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Browse all products' })).toHaveAttribute('href', '/store')
  })

  it('does not say the homepage is empty while blocks have products', async () => {
    renderHome()

    await expectBlockTitles(['Featured', 'Bestsellers', 'Top deals'])
    expect(screen.queryByText(/nothing on the homepage/)).not.toBeInTheDocument()
  })

  it('moves between banner slides with the arrows and dots', async () => {
    const user = renderHome()
    const carousel = await screen.findByRole('region', { name: 'Featured' })
    await within(carousel).findByRole('group', { name: '1 of 3' })

    await user.click(within(carousel).getByRole('button', { name: 'Next slide' }))
    const second = within(carousel).getByRole('group', { name: '2 of 3' })
    expect(within(second).getByRole('heading', { name: 'Palworld' })).toBeInTheDocument()
    expect(within(carousel).queryByRole('group', { name: '1 of 3' })).not.toBeInTheDocument()

    await user.click(within(carousel).getByRole('button', { name: 'Go to slide 3' }))
    const third = within(carousel).getByRole('group', { name: '3 of 3' })
    expect(within(third).getByRole('link', { name: 'View offers' })).toHaveAttribute('href', '/product/black-myth-wukong')

    await user.click(within(carousel).getByRole('button', { name: 'Next slide' })) // wraps around
    expect(within(carousel).getByRole('group', { name: '1 of 3' })).toBeInTheDocument()
  })

  it('links each product row to the matching store view', async () => {
    renderHome()
    await screen.findByRole('heading', { name: 'Bestsellers' })

    const seeAll = screen.getAllByRole('link', { name: 'See all' }).map((link) => link.getAttribute('href'))
    expect(seeAll).toEqual(['/store?sort=popular', '/store'])
  })
})

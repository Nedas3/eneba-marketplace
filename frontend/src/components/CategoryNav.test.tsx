import { render, screen, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'
import { CategoryNav } from './CategoryNav'

function renderAt(url: string) {
  const router = createMemoryRouter([{ path: '*', element: <CategoryNav /> }], { initialEntries: [url] })
  render(<RouterProvider router={router} />)
  return within(screen.getByRole('navigation', { name: 'Categories' }))
}

describe('CategoryNav', () => {
  it('links every category to a store filter', () => {
    const nav = renderAt('/')

    expect(nav.getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['All products', '/store'],
      ['Games', '/store?type=game'],
      ['DLCs', '/store?type=dlc'],
      ['Gift cards', '/store?type=gift_card'],
      ['Subscriptions', '/store?type=subscription'],
      ['New releases', '/store?sort=newest'],
    ])
    expect(nav.queryByRole('link', { current: 'page' })).not.toBeInTheDocument()
  })

  it('marks only the category being shown', () => {
    const nav = renderAt('/store?type=game')

    expect(nav.getByRole('link', { current: 'page' })).toHaveTextContent('Games')
  })

  it('marks nothing once other filters are added', () => {
    const nav = renderAt('/store?type=game&platform=steam')

    expect(nav.queryByRole('link', { current: 'page' })).not.toBeInTheDocument()
  })
})

import { render, screen } from '@testing-library/react'
import { createMemoryRouter, Outlet, RouterProvider, type RouteObject } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { routes } from '../router'
import { RouteError } from './RouteError'

function Boom({ message }: { message: string }): never {
  throw new Error(message)
}

function Shell() {
  return (
    <>
      <header>playkeys header</header>
      <Outlet />
    </>
  )
}

/** Same nesting as the app's router: layout, then an error boundary around the pages. */
function renderAt(url: string, { layoutFails = false } = {}) {
  const tree: RouteObject[] = [
    {
      element: layoutFails ? <Boom message="layout broke" /> : <Shell />,
      errorElement: <RouteError />,
      children: [
        {
          errorElement: <RouteError />,
          children: [
            { path: '/', element: <h1>Home</h1> },
            { path: '/broken', element: <Boom message="Cannot read properties of undefined" /> },
            {
              path: '/outdated',
              element: <Boom message="Failed to fetch dynamically imported module: /assets/StorePage-abc.js" />,
            },
          ],
        },
      ],
    },
  ]
  render(<RouterProvider router={createMemoryRouter(tree, { initialEntries: [url] })} />)
}

describe('RouteError', () => {
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {})) // React logs caught errors
  afterEach(() => vi.restoreAllMocks())

  it('shows a friendly error inside the layout when a page crashes', () => {
    renderAt('/broken')

    expect(screen.getByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument()
    expect(screen.getByText('playkeys header')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reload' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to homepage' })).toHaveAttribute('href', '/')
    expect(screen.queryByText(/Cannot read properties/)).not.toBeInTheDocument() // no technical details
  })

  it('asks for a reload when page files changed after a deploy', () => {
    renderAt('/outdated')

    expect(screen.getByRole('heading', { name: 'A new version of the site is available' })).toBeInTheDocument()
    expect(screen.getByText('Reload the page to continue.')).toBeInTheDocument()
  })

  it('still shows the error page if the layout itself fails', () => {
    renderAt('/', { layoutFails: true })

    expect(screen.getByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument()
  })

  it('reloads the page from the Reload button', async () => {
    const reload = vi.fn()
    vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, reload })
    renderAt('/broken')

    screen.getByRole('button', { name: 'Reload' }).click()

    expect(reload).toHaveBeenCalled()
  })

  it('is used by the app router at both levels', () => {
    expect(routes[0].errorElement).toBeDefined()
    expect(routes[0].children?.[0].errorElement).toBeDefined()
    expect(routes[0].children?.[0].children?.length).toBeGreaterThan(5)
  })
})

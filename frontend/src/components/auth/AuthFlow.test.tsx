import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, apiRequest } from '../../lib/api'
import { AuthProvider } from '../../lib/AuthProvider'
import { AccountPage } from '../../pages/AccountPage'
import { LoginPage } from '../../pages/LoginPage'
import { RegisterPage } from '../../pages/RegisterPage'
import { AccountNav } from './AccountNav'
import { RequireAuth } from './RequireAuth'

vi.mock('../../lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/api')>()),
  apiRequest: vi.fn(),
}))
const mockApi = vi.mocked(apiRequest)

const demo = { id: 1, name: 'Demo User', email: 'demo@example.com' }
const TOKEN_KEY = 'playkeys.token'

/** Fake auth API: demo@example.com / demo-password, "taken@example.com" exists. */
function fakeApi(path: string, options: { method?: string; body?: unknown } = {}) {
  const body = (options.body ?? {}) as Record<string, string>
  if (path === '/auth/login') {
    if (body.email === 'blocked@example.com') {
      return Promise.reject(new ApiError(429, { message: 'Too many login attempts. Please try again in 42 seconds.' }))
    }
    if (body.email === demo.email && body.password === 'demo-password') {
      return Promise.resolve({ user: demo, token: 'token-1' })
    }
    return Promise.reject(
      new ApiError(422, { message: 'Invalid.', errors: { email: ['These credentials do not match our records.'] } }),
    )
  }
  if (path === '/auth/register') {
    if (body.email === 'taken@example.com') {
      return Promise.reject(new ApiError(422, { errors: { email: ['The email has already been taken.'] } }))
    }
    return Promise.resolve({ user: { id: 2, name: body.name, email: body.email }, token: 'token-2' })
  }
  if (path === '/auth/me') {
    return localStorage.getItem(TOKEN_KEY) === 'expired'
      ? Promise.reject(new ApiError(401, { message: 'Unauthenticated.' }))
      : Promise.resolve({ user: demo })
  }
  if (path === '/auth/logout') return Promise.resolve(null)
  return Promise.reject(new Error(`unexpected request ${path}`))
}

function renderApp(url: string) {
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
          { path: '/orders', element: <h1>Orders page</h1> },
          { path: '/login', element: <LoginPage /> },
          { path: '/register', element: <RegisterPage /> },
          {
            path: '/account',
            element: (
              <RequireAuth>
                <AccountPage />
              </RequireAuth>
            ),
          },
        ],
      },
    ],
    { initialEntries: [url] },
  )
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  )
  return { user: userEvent.setup(), router }
}

const nav = () => within(screen.getByRole('navigation', { name: 'Account' }))

describe('accounts', () => {
  beforeEach(() => {
    localStorage.clear()
    mockApi.mockReset()
    mockApi.mockImplementation(fakeApi as typeof apiRequest)
  })
  afterEach(() => localStorage.clear())

  it('sends a guest to log in, then back to the protected page', async () => {
    const { user, router } = renderApp('/account')

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument()
    expect(router.state.location.search).toBe('?next=%2Faccount')

    await user.click(screen.getByRole('button', { name: 'Fill in' }))
    await user.click(screen.getByRole('button', { name: 'Log in' }))

    expect(await screen.findByRole('heading', { name: 'Your account' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/account')
    expect(screen.getByText('demo@example.com')).toBeInTheDocument()
    expect(localStorage.getItem(TOKEN_KEY)).toBe('token-1')
    expect(nav().getByRole('link', { name: /Demo User/ })).toHaveAttribute('href', '/account')
  })

  it('shows the server message under the field for wrong credentials', async () => {
    const { user } = renderApp('/login')

    await user.type(await screen.findByLabelText('Email'), 'demo@example.com')
    await user.type(screen.getByLabelText('Password'), 'wrong-password')
    await user.click(screen.getByRole('button', { name: 'Log in' }))

    expect(await screen.findByText('These credentials do not match our records.')).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true')
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull()
  })

  it('explains the login rate limit', async () => {
    const { user } = renderApp('/login')

    await user.type(await screen.findByLabelText('Email'), 'blocked@example.com')
    await user.type(screen.getByLabelText('Password'), 'whatever')
    await user.click(screen.getByRole('button', { name: 'Log in' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('try again in 42 seconds')
  })

  it('registers, showing field errors first', async () => {
    const { user, router } = renderApp('/register?next=%2Faccount')

    await user.type(await screen.findByLabelText('Name'), 'Ada')
    await user.type(screen.getByLabelText('Email'), 'taken@example.com')
    await user.type(screen.getByLabelText('Password'), 'long-enough')
    await user.type(screen.getByLabelText('Repeat password'), 'long-enough')
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByText('The email has already been taken.')).toBeInTheDocument()

    await user.clear(screen.getByLabelText('Email'))
    await user.type(screen.getByLabelText('Email'), 'ada@example.com')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(await screen.findByRole('heading', { name: 'Your account' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/account')
    expect(screen.getByText('ada@example.com')).toBeInTheDocument()
  })

  it('stays logged in after a reload and logs out from the header', async () => {
    localStorage.setItem(TOKEN_KEY, 'token-1')
    const { user, router } = renderApp('/account')

    expect(await screen.findByRole('heading', { name: 'Your account' })).toBeInTheDocument()

    await user.click(nav().getByRole('button', { name: 'Log out' }))

    expect(await nav().findByRole('link', { name: 'Log in' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull()
    expect(mockApi).toHaveBeenCalledWith('/auth/logout', { method: 'POST' })
  })

  it('treats an expired token as logged out', async () => {
    localStorage.setItem(TOKEN_KEY, 'expired')
    renderApp('/account')

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument()
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull()
  })

  it('ignores a next link to another site', async () => {
    const { user, router } = renderApp('/login?next=https%3A%2F%2Fevil.example')

    await user.click(await screen.findByRole('button', { name: 'Fill in' }))
    await user.click(screen.getByRole('button', { name: 'Log in' }))

    expect(await screen.findByRole('heading', { name: 'Home' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
  })

  it('explains a slow login on a sleeping server', async () => {
    mockApi.mockImplementation(((path: string) =>
      path === '/auth/login' ? new Promise(() => {}) : fakeApi(path)) as typeof apiRequest)
    const { user } = renderApp('/login')

    await user.click(await screen.findByRole('button', { name: 'Fill in' }))
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      await user.click(screen.getByRole('button', { name: 'Log in' }))
      expect(screen.queryByText(/Waking up the server/)).not.toBeInTheDocument()

      await act(() => vi.advanceTimersByTimeAsync(3000))

      expect(screen.getByRole('status')).toHaveTextContent('Waking up the server')
      expect(screen.getByRole('button', { name: 'Logging in…' })).toBeDisabled()
    } finally {
      vi.useRealTimers()
    }
  })

  describe('phone account menu', () => {
    async function openMenu(user: ReturnType<typeof userEvent.setup>) {
      const toggle = await screen.findByRole('button', { name: 'Account menu, Demo User' })
      await user.click(toggle)
      const menu = document.getElementById(toggle.getAttribute('aria-controls') ?? '')
      expect(menu).not.toBeNull()
      return { toggle, menu: within(menu as HTMLElement) }
    }

    beforeEach(() => localStorage.setItem(TOKEN_KEY, 'token-1'))

    it('opens with Orders, Account and Log out, and closes on Escape', async () => {
      const { user } = renderApp('/')
      const { toggle, menu } = await openMenu(user)

      expect(toggle).toHaveAttribute('aria-expanded', 'true')
      expect(menu.getByText('Demo User')).toBeInTheDocument()
      expect(menu.getByRole('link', { name: 'Orders' })).toHaveAttribute('href', '/orders')
      expect(menu.getByRole('link', { name: 'Account' })).toHaveAttribute('href', '/account')
      expect(menu.getByRole('button', { name: 'Log out' })).toBeInTheDocument()

      await user.keyboard('{Escape}')

      expect(toggle).toHaveAttribute('aria-expanded', 'false')
      expect(toggle).toHaveFocus()
      expect(document.getElementById(toggle.getAttribute('aria-controls') ?? '')).toBeNull()
    })

    it('closes on a tap outside it', async () => {
      const { user } = renderApp('/')
      const { toggle } = await openMenu(user)

      await user.click(screen.getByRole('heading', { name: 'Home' }))

      expect(toggle).toHaveAttribute('aria-expanded', 'false')
    })

    it('closes after choosing a page', async () => {
      const { user, router } = renderApp('/')
      const { toggle, menu } = await openMenu(user)

      await user.click(menu.getByRole('link', { name: 'Orders' }))

      expect(await screen.findByRole('heading', { name: 'Orders page' })).toBeInTheDocument()
      expect(router.state.location.pathname).toBe('/orders')
      expect(toggle).toHaveAttribute('aria-expanded', 'false')
    })

    it('logs out', async () => {
      const { user, router } = renderApp('/orders')
      const { menu } = await openMenu(user)

      await user.click(menu.getByRole('button', { name: 'Log out' }))

      expect(await nav().findByRole('link', { name: 'Log in' })).toBeInTheDocument()
      expect(router.state.location.pathname).toBe('/')
      expect(localStorage.getItem(TOKEN_KEY)).toBeNull()
    })
  })

  it('explains when the login check fails instead of logging out', async () => {
    localStorage.setItem(TOKEN_KEY, 'token-1')
    mockApi.mockImplementation(((path: string, options?: object) =>
      path === '/auth/me' ? Promise.reject(new ApiError(503, null)) : fakeApi(path, options)) as typeof apiRequest)
    renderApp('/account')

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("Couldn't check your login.")
    expect(within(alert).getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    expect(localStorage.getItem(TOKEN_KEY)).toBe('token-1') // a server problem is not a logout
  })
})

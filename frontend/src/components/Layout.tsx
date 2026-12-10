import { Link, NavLink, Outlet, ScrollRestoration } from 'react-router'
import { Container } from './Container'
import { SearchBox } from './SearchBox'
import { AccountNav } from './auth/AccountNav'
import { CartLink } from './cart/CartLink'
import { CartNotices } from './cart/CartNotices'

export function Layout() {
  return (
    <div className="flex min-h-screen flex-col">
      {/* New pages start at the top; Back returns to the previous scroll position. */}
      <ScrollRestoration />
      <header className="bg-surface shadow-card">
        {/* On phones the search box wraps onto its own row under the logo. */}
        <Container className="flex flex-wrap items-center gap-x-8 gap-y-3 py-3">
          <Link to="/" className="flex h-11 items-center text-2xl font-bold tracking-tight">
            playkeys<span className="text-accent">.</span>
          </Link>
          <NavLink
            to="/store"
            className={({ isActive }) => `flex h-11 items-center text-sm font-bold hover:text-accent ${isActive ? 'text-accent' : ''}`}
          >
            Store
          </NavLink>
          <div className="order-last w-full sm:order-none sm:w-auto sm:max-w-xl sm:flex-1">
            <SearchBox />
          </div>
          <div className="ml-auto flex items-center gap-1">
            <CartLink />
            <AccountNav />
          </div>
        </Container>
      </header>

      <main className="flex-1 py-8">
        <Container>
          <CartNotices />
          <Outlet />
        </Container>
      </main>

      <footer className="border-t border-line bg-deep py-6 text-center text-xs text-muted">
        <Container className="space-y-1">
          <p>Demo project for the Eneba internship: not affiliated with Eneba, no real payments or keys.</p>
          <p>Game names, descriptions and images come from the public Steam store.</p>
        </Container>
      </footer>
    </div>
  )
}

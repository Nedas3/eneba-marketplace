import { Suspense } from 'react'
import { Link, Outlet, ScrollRestoration } from 'react-router'
import { CATEGORIES } from '../lib/categories'
import { CategoryNav } from './CategoryNav'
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
      <a
        href="#main"
        className="sr-only z-50 rounded-sm bg-accent font-bold text-on-accent focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:px-4 focus:py-3"
      >
        Skip to content
      </a>
      <header className="bg-surface shadow-card">
        {/* On phones the search box wraps onto its own row under the logo. */}
        <Container className="flex flex-wrap items-center gap-x-8 gap-y-3 py-3 sm:py-4">
          <Link to="/" className="flex h-11 items-center text-2xl font-bold tracking-tight">
            playkeys<span className="text-accent">.</span>
          </Link>
          <div className="order-last w-full sm:order-none sm:w-auto sm:flex-1">
            <SearchBox />
          </div>
          <div className="ml-auto flex items-center gap-1 sm:ml-0">
            <CartLink />
            <AccountNav />
          </div>
        </Container>
        <CategoryNav />
      </header>

      <main id="main" tabIndex={-1} className="min-h-screen flex-1 py-8">
        <Container>
          <CartNotices />
          {/* While a page's file downloads (usually a fraction of a second). */}
          <Suspense fallback={<PageLoading />}>
            <Outlet />
          </Suspense>
        </Container>
      </main>

      <footer className="border-t border-line bg-deep pt-10 pb-6 text-sm text-muted">
        <Container className="space-y-8">
          <div className="grid gap-8 sm:grid-cols-[2fr_1fr_1fr]">
            <div className="space-y-2">
              <Link to="/" className="inline-block text-xl font-bold text-text">
                playkeys<span className="text-accent">.</span>
              </Link>
              <p className="max-w-sm">
                Demo project for the Eneba internship: not affiliated with Eneba, no real payments or keys.
              </p>
            </div>
            <FooterLinks title="Store" links={CATEGORIES} />
            <FooterLinks
              title="Your account"
              links={[
                { label: 'Cart', to: '/cart' },
                { label: 'Orders', to: '/orders' },
                { label: 'Account', to: '/account' },
              ]}
            />
          </div>
          <p className="border-t border-line pt-6 text-xs">
            Game names, descriptions and images come from the public Steam store.
          </p>
        </Container>
      </footer>
    </div>
  )
}

function FooterLinks({ title, links }: { title: string; links: readonly { label: string; to: string }[] }) {
  return (
    <nav aria-label={`${title} links`}>
      <h2 className="mb-2 text-xs font-bold tracking-wide text-text uppercase">{title}</h2>
      <ul>
        {links.map((link) => (
          <li key={link.to}>
            <Link to={link.to} className="flex h-11 items-center hover:text-accent sm:h-8">
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

function PageLoading() {
  return (
    <div className="min-h-[60vh]">
      <p role="status" className="sr-only">
        Loading…
      </p>
    </div>
  )
}

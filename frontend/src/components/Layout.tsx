import { Link, Outlet } from 'react-router'

export function Layout() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-white/10">
        <div className="mx-auto flex max-w-7xl items-center px-4 py-4">
          <Link to="/" className="text-xl font-bold">
            Eneba Marketplace
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8">
        <Outlet />
      </main>

      <footer className="border-t border-white/10 py-6 text-center text-xs text-muted">
        Demo project for the Eneba internship — not affiliated with Eneba, no real payments.
      </footer>
    </div>
  )
}

import { Link, Outlet } from 'react-router'
import { Container } from './Container'

export function Layout() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="bg-surface shadow-card">
        <Container className="flex h-16 items-center gap-6">
          <Link to="/" className="text-2xl font-bold tracking-tight">
            playkeys<span className="text-accent">.</span>
          </Link>
          {/* Search box goes here (Phase 3 step 5). */}
          <div className="flex-1" />
        </Container>
      </header>

      <main className="flex-1 py-8">
        <Container>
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

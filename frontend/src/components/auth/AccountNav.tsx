import { Link, useNavigate } from 'react-router'
import { useAuth } from '../../lib/authContext'

/** Header: "Log in / Register" for guests, the user's name and "Log out" when logged in. */
export function AccountNav() {
  const { status, user, logout } = useAuth()
  const navigate = useNavigate()

  if (status === 'loading') return <div className="h-10 w-24" aria-hidden />

  if (!user) {
    return (
      <nav aria-label="Account" className="flex items-center gap-2">
        <Link to="/login" className="flex h-10 items-center rounded-md px-3 text-sm font-bold hover:text-accent">
          Log in
        </Link>
        <Link
          to="/register"
          className="hidden h-10 items-center rounded-md bg-accent px-4 text-sm font-bold text-on-accent hover:bg-accent-hover sm:flex"
        >
          Register
        </Link>
      </nav>
    )
  }

  return (
    <nav aria-label="Account" className="flex items-center gap-2">
      <Link to="/orders" className="flex h-10 items-center rounded-md px-3 text-sm font-bold hover:text-accent">
        Orders
      </Link>
      <Link to="/account" className="flex h-10 max-w-40 items-center gap-2 rounded-md px-3 text-sm font-bold hover:text-accent">
        <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-raised text-xs">
          {user.name.charAt(0).toUpperCase()}
        </span>
        <span className="truncate">{user.name}</span>
      </Link>
      <button
        type="button"
        onClick={async () => {
          // Leave first: on a protected page, logging out first would send the
          // guard to the login page instead.
          navigate('/')
          await logout()
        }}
        className="h-10 rounded-md px-3 text-sm text-muted hover:text-accent"
      >
        Log out
      </button>
    </nav>
  )
}

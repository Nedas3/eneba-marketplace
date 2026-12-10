import { useEffect, useId, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAuth } from '../../lib/authContext'

/**
 * Header: "Log in / Register" for guests. Logged in: Orders, the user's name and
 * "Log out" inline on wider screens, folded into one account menu on phones.
 */
export function AccountNav() {
  const { status, user, logout } = useAuth()
  const navigate = useNavigate()

  if (status === 'loading') return <div className="h-11 w-24" aria-hidden />

  if (!user) {
    return (
      <nav aria-label="Account" className="flex items-center gap-2">
        <Link to="/login" className="flex h-11 items-center rounded-md px-3 text-sm font-bold hover:text-accent">
          Log in
        </Link>
        <Link
          to="/register"
          className="hidden h-11 items-center rounded-md bg-accent px-4 text-sm font-bold text-on-accent hover:bg-accent-hover sm:flex"
        >
          Register
        </Link>
      </nav>
    )
  }

  async function logOut() {
    // Leave first: on a protected page, logging out first would send the
    // guard to the login page instead.
    navigate('/')
    await logout()
  }

  return (
    <nav aria-label="Account" className="flex items-center gap-2">
      <div className="hidden items-center gap-2 sm:flex">
        <Link to="/orders" className="flex h-11 items-center rounded-md px-3 text-sm font-bold hover:text-accent">
          Orders
        </Link>
        <Link
          to="/account"
          className="flex h-11 max-w-40 items-center gap-2 rounded-md px-3 text-sm font-bold hover:text-accent"
        >
          <Initial name={user.name} />
          <span className="truncate">{user.name}</span>
        </Link>
        <button type="button" onClick={logOut} className="h-11 rounded-md px-3 text-sm text-muted hover:text-accent">
          Log out
        </button>
      </div>
      <AccountMenu name={user.name} onLogout={logOut} />
    </nav>
  )
}

/** Phones only: one round button opening Orders, Account and Log out. */
function AccountMenu({ name, onLogout }: { name: string; onLogout: () => void }) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuId = useId()

  useEffect(() => {
    if (!open) return
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      setOpen(false)
      buttonRef.current?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const close = () => setOpen(false)
  const item = 'flex h-11 w-full items-center rounded-md px-3 text-left text-sm hover:bg-raised'

  return (
    <div ref={rootRef} className="relative sm:hidden">
      <button
        ref={buttonRef}
        type="button"
        aria-label={`Account menu, ${name}`}
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
        className="flex size-11 items-center justify-center rounded-full hover:text-accent"
      >
        <Initial name={name} />
      </button>
      {open && (
        <div id={menuId} className="absolute top-full right-0 z-30 mt-2 w-56 rounded-md bg-deep p-2 shadow-card">
          <p className="truncate px-3 pt-1 pb-2 text-xs text-muted">
            Logged in as <span className="font-bold text-text">{name}</span>
          </p>
          <ul>
            <li>
              <Link to="/orders" onClick={close} className={`${item} font-bold`}>
                Orders
              </Link>
            </li>
            <li>
              <Link to="/account" onClick={close} className={`${item} font-bold`}>
                Account
              </Link>
            </li>
            <li>
              <button
                type="button"
                onClick={() => {
                  close()
                  onLogout()
                }}
                className={`${item} text-muted`}
              >
                Log out
              </button>
            </li>
          </ul>
        </div>
      )}
    </div>
  )
}

function Initial({ name }: { name: string }) {
  return (
    <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-raised text-xs">
      {name.charAt(0).toUpperCase()}
    </span>
  )
}

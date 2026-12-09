import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { useAuth } from '../../lib/authContext'
import { ServerWakeNotice } from '../ServerWakeNotice'
import { Skeleton } from '../Skeleton'

/** Protected page: guests go to the login page and come back here afterwards. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth()
  const location = useLocation()

  if (status === 'guest') {
    const next = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`/login?next=${next}`} replace />
  }

  if (status === 'error') {
    return (
      <p role="alert" className="rounded-md bg-raised px-4 py-3 text-sm">
        Couldn't check your login.{' '}
        <button type="button" onClick={() => window.location.reload()} className="font-medium text-accent hover:underline">
          Try again
        </button>
      </p>
    )
  }

  if (status === 'loading') {
    return (
      <div className="space-y-4">
        <ServerWakeNotice loading />
        <Skeleton className="h-40" />
      </div>
    )
  }

  return children
}

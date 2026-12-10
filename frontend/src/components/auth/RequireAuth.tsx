import type { ReactNode } from 'react'
import { Notice } from '../Notice'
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
      <Notice tone="error" onRetry={() => window.location.reload()}>
        Couldn't check your login.
      </Notice>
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

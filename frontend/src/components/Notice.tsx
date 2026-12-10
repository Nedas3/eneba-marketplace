import type { ReactNode } from 'react'
import { cn } from '../lib/cn'
import { failureReason } from '../lib/errors'

/**
 * The one message box of the site. "info" for empty results and hints (a
 * polite status), "error" for something that failed (an alert). Give an error
 * its `error` to add why it failed; `onRetry` adds a "Try again" button.
 */
export function Notice({
  tone = 'info',
  error,
  onRetry,
  children,
  className,
}: {
  tone?: 'info' | 'error'
  error?: unknown
  onRetry?: () => void
  children: ReactNode
  className?: string
}) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'rounded-sm border px-4 py-3 text-sm',
        tone === 'error' ? 'border-danger/70 bg-danger/15' : 'border-line bg-deep/60',
        className,
      )}
    >
      <p>
        {children}
        {error !== undefined && <span className="text-muted"> {failureReason(error)}</span>}
      </p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="-mb-2 flex h-11 items-center font-medium text-accent hover:underline"
        >
          Try again
        </button>
      )}
    </div>
  )
}

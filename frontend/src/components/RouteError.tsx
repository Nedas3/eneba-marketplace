import { isRouteErrorResponse, Link, useRouteError } from 'react-router'
import { isChunkLoadError } from '../lib/errors'
import { NotFoundPage } from '../pages/NotFoundPage'

/**
 * Shown instead of React Router's developer error screen when a page crashes.
 * Inside the layout (header and footer stay) for page errors; on its own if
 * the layout itself fails.
 */
export function RouteError() {
  const error = useRouteError()

  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundPage />

  // After a new deploy, an open tab may ask for page files that no longer exist.
  const outdated = error instanceof Error && isChunkLoadError(error)

  return (
    <section role="alert" className="mx-auto max-w-xl space-y-4 py-12 text-center">
      <title>Something went wrong | playkeys</title>
      <h1 className="text-2xl font-bold">{outdated ? 'A new version of the site is available' : 'Something went wrong'}</h1>
      <p className="text-muted">
        {outdated
          ? 'Reload the page to continue.'
          : 'This page ran into a problem. Reloading usually helps; your cart and login are kept.'}
      </p>
      <div className="flex justify-center gap-3">
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="h-11 rounded-md bg-accent px-5 text-sm font-bold text-on-accent hover:bg-accent-hover"
        >
          Reload
        </button>
        <Link to="/" reloadDocument className="flex h-11 items-center rounded-md bg-raised px-5 text-sm font-bold hover:bg-surface">
          Go to homepage
        </Link>
      </div>
    </section>
  )
}

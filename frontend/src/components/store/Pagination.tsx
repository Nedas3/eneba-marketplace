import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { cn } from '../../lib/cn'
import { pageItems } from '../../lib/pagination'

/**
 * "‹ 1 … 4 5 6 … 10 ›" as links (so pages can be opened in a new tab). Each page
 * starts at the top (ScrollRestoration in Layout).
 */
export function Pagination({
  current,
  last,
  hrefFor,
}: {
  current: number
  last: number
  hrefFor: (page: number) => string
}) {
  if (last <= 1) return null

  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-center gap-1">
      <PageLink href={current > 1 ? hrefFor(current - 1) : null} label="Previous page">
        ‹
      </PageLink>
      {pageItems(current, last).map((item, index) =>
        item === 'gap' ? (
          <span key={`gap-${index}`} className="px-2 text-muted">
            …
          </span>
        ) : (
          <PageLink key={item} href={hrefFor(item)} label={`Page ${item}`} active={item === current}>
            {item}
          </PageLink>
        ),
      )}
      <PageLink href={current < last ? hrefFor(current + 1) : null} label="Next page">
        ›
      </PageLink>
    </nav>
  )
}

function PageLink({
  href,
  label,
  active = false,
  children,
}: {
  href: string | null
  label: string
  active?: boolean
  children: ReactNode
}) {
  const className = cn(
    'flex size-10 items-center justify-center rounded-md text-sm font-bold',
    active ? 'bg-accent text-on-accent' : 'bg-raised hover:bg-surface',
    href === null && 'pointer-events-none opacity-40',
  )

  if (href === null) {
    return (
      <span aria-label={label} aria-disabled className={className}>
        {children}
      </span>
    )
  }

  return (
    <Link
      to={href}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      className={className}
    >
      {children}
    </Link>
  )
}

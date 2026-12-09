import { Link } from 'react-router'

export interface FilterChip {
  key: string
  label: string
  /** Link that removes this filter. */
  href: string
}

/** Selected filters as removable chips, plus "Clear filters". */
export function ActiveFilters({ chips, clearHref }: { chips: FilterChip[]; clearHref: string }) {
  if (chips.length === 0) return null

  return (
    <ul className="flex flex-wrap items-center gap-2" aria-label="Active filters">
      {chips.map((chip) => (
        <li key={chip.key}>
          <Link
            to={chip.href}
            preventScrollReset
            aria-label={`Remove filter ${chip.label}`}
            className="inline-flex items-center gap-1.5 rounded-sm bg-raised px-2.5 py-1 text-xs font-medium hover:bg-surface"
          >
            {chip.label} <span aria-hidden className="text-muted">×</span>
          </Link>
        </li>
      ))}
      <li>
        <Link to={clearHref} preventScrollReset className="text-xs font-medium text-accent hover:underline">
          Clear filters
        </Link>
      </li>
    </ul>
  )
}

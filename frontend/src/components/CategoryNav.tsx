import { Link, useLocation } from 'react-router'
import { CATEGORIES } from '../lib/categories'
import { cn } from '../lib/cn'

/** Second header row. Scrolls sideways on phones instead of wrapping. */
export function CategoryNav() {
  const { pathname, search } = useLocation()
  const current = pathname + search

  return (
    <nav aria-label="Categories" className="bg-deep/50">
      <ul className="mx-auto flex max-w-page gap-1 overflow-x-auto px-2 [scrollbar-width:none]">
        {CATEGORIES.map((category) => {
          const active = current === category.to
          return (
            <li key={category.to} className="shrink-0">
              <Link
                to={category.to}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex h-11 items-center px-2 text-sm font-medium whitespace-nowrap hover:text-accent',
                  active && 'text-accent',
                )}
              >
                {category.label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { MIN_SEARCH_LENGTH, useSearchSuggestions, useTypeLabel } from '../lib/catalog'
import { cn } from '../lib/cn'
import { formatPrice } from '../lib/format'
import type { SearchSuggestion } from '../lib/types'
import { useDebouncedValue } from '../lib/useDebouncedValue'

/** Wait this long after the last keystroke before asking the API. */
export const SUGGEST_DELAY_MS = 250

/**
 * Header search with autocomplete (ARIA combobox pattern). Typing shows up to 8
 * typo-tolerant matches; ↑/↓ highlight, Enter opens the highlighted product or
 * all results, Esc closes.
 */
export function SearchBox() {
  const navigate = useNavigate()
  const listId = useId()
  const rootRef = useRef<HTMLFormElement>(null)

  // On the results page, show the term being searched for (null elsewhere).
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const urlTerm = location.pathname === '/store' ? (searchParams.get('q') ?? '') : null

  const [term, setTerm] = useState(urlTerm ?? '')
  const [open, setOpen] = useState(false)

  // When the URL's term changes (new search, back button), copy it into the box.
  // Done during render rather than in an effect, as React recommends.
  const [syncedUrlTerm, setSyncedUrlTerm] = useState(urlTerm)
  if (urlTerm !== syncedUrlTerm) {
    setSyncedUrlTerm(urlTerm)
    if (urlTerm !== null) setTerm(urlTerm)
  }

  /** Highlighted row: 0..n-1 are products, n is "See all results", -1 is none. */
  const [active, setActive] = useState(-1)

  const query = term.trim()
  const debounced = useDebouncedValue(query, SUGGEST_DELAY_MS)
  const suggestions = useSearchSuggestions(debounced)
  const items = suggestions.data ?? []
  const rowCount = items.length + 1

  const showList =
    open && query.length >= MIN_SEARCH_LENGTH && (suggestions.data !== undefined || suggestions.isError)

  // Close when clicking anywhere outside the search box.
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [])

  function close() {
    setOpen(false)
    setActive(-1)
  }

  function openProduct(item: SearchSuggestion) {
    close()
    navigate(`/product/${item.slug}`)
  }

  function searchAll() {
    if (query.length < MIN_SEARCH_LENGTH) return
    close()
    navigate(`/store?q=${encodeURIComponent(query)}`)
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    const item = items[active]
    if (showList && item) openProduct(item)
    else searchAll()
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      close()
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!showList || items.length === 0) return
      event.preventDefault()
      // Wrap around: past the last row back to the first, and the other way.
      const down = event.key === 'ArrowDown'
      setActive((current) => {
        if (down) return current >= rowCount - 1 ? 0 : current + 1
        return current <= 0 ? rowCount - 1 : current - 1
      })
    }
  }

  return (
    <form
      ref={rootRef}
      role="search"
      onSubmit={onSubmit}
      className="relative w-full"
    >
      <SearchIcon />
      <input
        type="search"
        value={term}
        maxLength={100}
        placeholder="Search for games, gift cards…"
        aria-label="Search products"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
        onChange={(event) => {
          setTerm(event.target.value)
          setOpen(true)
          setActive(-1)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        className="h-11 w-full rounded-sm border border-white/40 bg-transparent pr-4 pl-10 text-sm text-text outline-none placeholder:text-muted hover:border-white/70 focus:border-accent focus:ring-1 focus:ring-accent sm:h-12 sm:text-base"
      />

      {showList && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Search suggestions"
          className="absolute top-full right-0 left-0 z-50 mt-1 overflow-hidden rounded-md bg-deep py-1 shadow-card"
        >
          {suggestions.isError && items.length === 0 ? (
            <li className="px-4 py-3 text-sm text-muted">Suggestions are unavailable, press Enter to search.</li>
          ) : items.length === 0 ? (
            <li className="px-4 py-3 text-sm text-muted">No matches, press Enter to search all products.</li>
          ) : (
            <>
              {items.map((item, index) => (
                <SuggestionRow
                  key={item.slug}
                  id={`${listId}-${index}`}
                  item={item}
                  active={index === active}
                  onHover={() => setActive(index)}
                  onSelect={() => openProduct(item)}
                />
              ))}
              <li
                id={`${listId}-${items.length}`}
                role="option"
                aria-selected={active === items.length}
                onMouseEnter={() => setActive(items.length)}
                onMouseDown={(event) => event.preventDefault()} // keep focus in the input
                onClick={searchAll}
                className={cn(
                  'cursor-pointer border-t border-line px-4 py-2.5 text-sm font-medium text-accent',
                  active === items.length && 'bg-surface',
                )}
              >
                See all results for “{query}”
              </li>
            </>
          )}
        </ul>
      )}
    </form>
  )
}

function SuggestionRow({
  id,
  item,
  active,
  onHover,
  onSelect,
}: {
  id: string
  item: SearchSuggestion
  active: boolean
  onHover: () => void
  onSelect: () => void
}) {
  const typeLabel = useTypeLabel(item.type)

  return (
    <li
      id={id}
      role="option"
      aria-selected={active}
      onMouseEnter={onHover}
      onMouseDown={(event) => event.preventDefault()} // keep focus in the input
      onClick={onSelect}
      className={cn('flex cursor-pointer items-center gap-3 px-3 py-2', active && 'bg-surface')}
    >
      <div className="aspect-[460/215] w-16 shrink-0 overflow-hidden rounded-sm bg-raised">
        {item.cover_image_url && <img src={item.cover_image_url} alt="" className="size-full object-cover" />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{item.name}</p>
        <p className="text-xs text-muted">{typeLabel}</p>
      </div>
      <span className={cn('shrink-0 text-sm font-bold', item.lowest_price_cents === null && 'font-normal text-muted')}>
        {item.lowest_price_cents === null ? 'Out of stock' : formatPrice(item.lowest_price_cents)}
      </span>
    </li>
  )
}

function SearchIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  )
}

const SORTS = [
  { value: 'relevance', label: 'Best match' },
  { value: 'popular', label: 'Most popular' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'newest', label: 'Newest' },
  { value: 'name', label: 'Name: A–Z' },
]

/** Sort menu; "Best match" only makes sense (and is the default) when searching. */
export function SortSelect({
  value,
  searching,
  onChange,
}: {
  value: string | null
  searching: boolean
  onChange: (sort: string) => void
}) {
  const current = value ?? (searching ? 'relevance' : 'popular')

  return (
    <label className="flex items-center gap-2 text-sm text-muted">
      Sort by
      <select
        value={current}
        onChange={(event) => onChange(event.target.value)}
        className="h-11 rounded-md bg-raised px-3 text-sm font-medium text-text outline-none focus:ring-2 focus:ring-accent"
      >
        {SORTS.filter((sort) => searching || sort.value !== 'relevance').map((sort) => (
          <option key={sort.value} value={sort.value} className="bg-deep">
            {sort.label}
          </option>
        ))}
      </select>
    </label>
  )
}

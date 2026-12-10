import { useState } from 'react'
import type { FacetCounts } from '../../lib/types'
import { Skeleton } from '../Skeleton'

export interface FilterChoice {
  value: string
  label: string
}

/**
 * One filter group as checkboxes with result counts, e.g. "Xbox (57)". Options
 * with no results are disabled unless already ticked. Long lists show the first
 * `visibleCount` (plus any ticked ones) until expanded.
 */
export function CheckboxFilter({
  title,
  options,
  selected,
  counts,
  onToggle,
  visibleCount = Infinity,
  placeholderRows = 0,
}: {
  title: string
  options: FilterChoice[]
  selected: string[]
  counts: FacetCounts | undefined
  onToggle: (value: string) => void
  visibleCount?: number
  /** Rows to hold the box's usual height while its options load, so nothing below jumps. */
  placeholderRows?: number
}) {
  const [expanded, setExpanded] = useState(false)
  const shown = expanded
    ? options
    : options.filter((option, index) => index < visibleCount || selected.includes(option.value))

  return (
    // The box wraps the fieldset: a fieldset draws its legend on its own top edge.
    <div className="rounded-sm bg-deep/40 p-4">
      <fieldset className="space-y-1">
        <legend className="mb-2 text-sm font-bold">{title}</legend>

        {options.length === 0 &&
          Array.from({ length: placeholderRows }, (_, i) => (
            <div key={i} aria-hidden className="flex min-h-11 items-center lg:min-h-8">
              <Skeleton className="h-4 w-3/4" />
            </div>
          ))}

        {shown.map((option) => {
          const checked = selected.includes(option.value)
          const count = counts?.[option.value] ?? 0
          const disabled = counts !== undefined && count === 0 && !checked

          return (
            <label
              key={option.value}
              className={`flex min-h-11 items-center gap-2 py-1 text-sm lg:min-h-8 ${disabled ? 'cursor-not-allowed text-muted/50' : 'cursor-pointer hover:text-accent'}`}
            >
              <input
                type="checkbox"
                checked={checked}
                disabled={disabled}
                onChange={() => onToggle(option.value)}
                className="size-4 accent-accent"
              />
              <span className="flex-1">{option.label}</span>
              {counts !== undefined && <span className="text-xs text-muted">{count}</span>}
            </label>
          )
        })}

        {options.length > visibleCount && (
          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            className="flex min-h-11 items-center text-xs font-medium text-accent hover:underline lg:min-h-8"
          >
            {expanded ? 'Show less' : `Show all ${options.length}`}
          </button>
        )}
      </fieldset>
    </div>
  )
}

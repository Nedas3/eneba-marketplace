import { useState } from 'react'
import type { FacetCounts } from '../../lib/types'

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
}: {
  title: string
  options: FilterChoice[]
  selected: string[]
  counts: FacetCounts | undefined
  onToggle: (value: string) => void
  visibleCount?: number
}) {
  const [expanded, setExpanded] = useState(false)
  const shown = expanded
    ? options
    : options.filter((option, index) => index < visibleCount || selected.includes(option.value))

  return (
    <fieldset className="space-y-1">
      <legend className="mb-2 text-sm font-bold">{title}</legend>

      {shown.map((option) => {
        const checked = selected.includes(option.value)
        const count = counts?.[option.value] ?? 0
        const disabled = counts !== undefined && count === 0 && !checked

        return (
          <label
            key={option.value}
            className={`flex items-center gap-2 py-1 text-sm ${disabled ? 'cursor-not-allowed text-muted/50' : 'cursor-pointer hover:text-accent'}`}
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
          className="pt-1 text-xs font-medium text-accent hover:underline"
        >
          {expanded ? 'Show less' : `Show all ${options.length}`}
        </button>
      )}
    </fieldset>
  )
}

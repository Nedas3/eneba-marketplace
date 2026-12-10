import { useState, type FormEvent } from 'react'
import { MAX_PRICE_EUROS, parsePriceInput } from '../../lib/storeParams'
import { Button } from '../Button'

/**
 * Min/max price in euros, applied with a button (not on every keystroke).
 * Checks the input first so the API never gets a range it would reject.
 * Give it a key that changes with the URL values to reset the inputs.
 */
export function PriceFilter({
  min,
  max,
  placeholderMin,
  placeholderMax,
  onApply,
}: {
  min: string
  max: string
  placeholderMin?: number
  placeholderMax?: number
  onApply: (min: string, max: string) => void
}) {
  const [minInput, setMinInput] = useState(min)
  const [maxInput, setMaxInput] = useState(max)
  const [error, setError] = useState<string | null>(null)

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    const low = parsePriceInput(minInput)
    const high = parsePriceInput(maxInput)

    if (low === 'invalid' || high === 'invalid') {
      setError(`Enter a price between €0 and €${MAX_PRICE_EUROS.toLocaleString('en-IE')}.`)
    } else if (low !== null && high !== null && low > high) {
      setError('The minimum price is higher than the maximum.')
    } else {
      setError(null)
      onApply(low === null ? '' : String(low), high === null ? '' : String(high))
    }
  }

  const inputClass =
    'h-11 w-full min-w-0 rounded-md bg-black/20 px-3 text-sm shadow-[inset_0_1px_3px_var(--color-deep)] outline-none placeholder:text-muted focus:ring-2 focus:ring-accent'

  return (
    <form onSubmit={onSubmit} className="space-y-2 rounded-sm bg-deep/40 p-4">
      <p className="text-sm font-bold">Price range (EUR)</p>
      <div className="flex items-center gap-2">
        <input
          inputMode="decimal"
          aria-label="Minimum price in euros"
          placeholder={placeholderMin === undefined ? 'Min' : String(placeholderMin)}
          value={minInput}
          onChange={(event) => setMinInput(event.target.value)}
          className={inputClass}
        />
        <span className="text-muted">–</span>
        <input
          inputMode="decimal"
          aria-label="Maximum price in euros"
          placeholder={placeholderMax === undefined ? 'Max' : String(placeholderMax)}
          value={maxInput}
          onChange={(event) => setMaxInput(event.target.value)}
          className={inputClass}
        />
      </div>
      {error && (
        <p role="alert" className="text-xs text-danger-text">
          {error}
        </p>
      )}
      <Button type="submit" variant="secondary" className="w-full">
        Apply
      </Button>
    </form>
  )
}

import { cn } from '../lib/cn'
import { formatPrice } from '../lib/format'

/** Price in cents, with the retail price struck through when it is higher. */
export function Price({
  cents,
  retailCents,
  className,
}: {
  cents: number
  retailCents?: number
  className?: string
}) {
  return (
    <span className={cn('inline-flex items-baseline gap-2', className)}>
      <span className="text-xl font-bold">{formatPrice(cents)}</span>
      {retailCents !== undefined && retailCents > cents && (
        <s className="text-xs text-muted">{formatPrice(retailCents)}</s>
      )}
    </span>
  )
}

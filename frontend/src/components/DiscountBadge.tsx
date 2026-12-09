/** Red "-45%" label; renders nothing without a discount. */
export function DiscountBadge({ percent }: { percent: number }) {
  if (percent <= 0) return null

  return (
    <span className="rounded-sm bg-danger px-1.5 py-0.5 text-xs leading-none font-bold text-text">
      -{percent}%
    </span>
  )
}

/** Green "-45%" next to the old price; renders nothing without a discount. */
export function DiscountBadge({ percent }: { percent: number }) {
  if (percent <= 0) return null

  return <span className="text-xs font-bold text-success">-{percent}%</span>
}

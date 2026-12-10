import { cn } from '../lib/cn'

/** Pulsing placeholder block shown while data loads. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('animate-pulse rounded-sm bg-white/10', className)} />
}

/** Same shape as ProductCard, so the grid doesn't jump when products arrive. */
export function ProductCardSkeleton() {
  return (
    <div className="flex flex-col overflow-hidden rounded-sm border border-white/15 bg-deep shadow-card">
      <div className="aspect-[460/215] bg-white/5" />
      <div className="flex flex-col gap-2 p-3">
        <Skeleton className="h-4 w-4/5" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="mt-3 h-6 w-1/3" />
      </div>
    </div>
  )
}

import { useId, useRef } from 'react'
import { Link } from 'react-router'
import { useBlockItems, type HomepageBlock } from '../../lib/homepage'
import type { ProductListItem } from '../../lib/types'
import { ProductCard } from '../ProductCard'
import { ProductCardSkeleton } from '../Skeleton'
import { BlockError } from './BlockError'

/** A titled, horizontally scrolling row of product cards (swipe on phones, arrows on desktop). */
export function ProductRow({ block, seeAllHref }: { block: HomepageBlock; seeAllHref: string }) {
  const products = useBlockItems<ProductListItem>(block.endpoint)
  const scroller = useRef<HTMLDivElement>(null)
  const headingId = useId()

  if (products.isSuccess && products.data.length === 0) return null

  // Scroll by most of the visible width, so one card stays in view for context.
  const scrollPage = (direction: 1 | -1) => {
    const element = scroller.current
    element?.scrollBy?.({ left: direction * element.clientWidth * 0.9, behavior: 'smooth' })
  }

  return (
    <section aria-labelledby={headingId} className="space-y-4">
      <div className="flex items-center gap-4">
        <h2 id={headingId} className="text-2xl font-bold">
          {block.title}
        </h2>
        <Link to={seeAllHref} className="flex h-11 items-center px-1 text-sm font-medium text-accent hover:underline">
          See all
        </Link>
        <div className="ml-auto hidden gap-2 sm:flex">
          <RowArrow label={`Scroll ${block.title} left`} onClick={() => scrollPage(-1)}>
            ‹
          </RowArrow>
          <RowArrow label={`Scroll ${block.title} right`} onClick={() => scrollPage(1)}>
            ›
          </RowArrow>
        </div>
      </div>

      {products.isError ? (
        <BlockError title={block.title} error={products.error} onRetry={() => products.refetch()} />
      ) : (
        <div
          ref={scroller}
          className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 [scrollbar-width:thin]"
        >
          {products.isPending
            ? Array.from({ length: 5 }, (_, i) => (
                <div key={i} className="w-56 shrink-0">
                  <ProductCardSkeleton />
                </div>
              ))
            : products.data.map((product) => (
                <div key={product.id} className="w-56 shrink-0 snap-start">
                  <ProductCard product={product} />
                </div>
              ))}
        </div>
      )}
    </section>
  )
}

function RowArrow({ label, onClick, children }: { label: string; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="flex size-8 items-center justify-center rounded-full bg-raised text-lg hover:bg-surface"
    >
      {children}
    </button>
  )
}

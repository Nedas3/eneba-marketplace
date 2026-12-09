import { Link } from 'react-router'
import { cn } from '../lib/cn'
import type { ProductListItem } from '../lib/types'
import { DiscountBadge } from './DiscountBadge'
import { PlatformBadge } from './PlatformBadge'
import { Price } from './Price'

/**
 * Store/homepage tile. Covers are Steam header images (460×215 with the title
 * in them), so the card keeps their wide ratio instead of cropping square.
 */
export function ProductCard({ product }: { product: ProductListItem }) {
  return (
    <Link
      to={`/product/${product.slug}`}
      className="group flex flex-col overflow-hidden rounded-md bg-raised shadow-card transition-colors duration-150 hover:bg-surface"
    >
      <div className="aspect-[460/215] bg-deep">
        {product.cover_image_url && (
          <img
            src={product.cover_image_url}
            alt=""
            loading="lazy"
            className={cn('size-full object-cover', !product.in_stock && 'opacity-40 grayscale')}
          />
        )}
      </div>

      <div className="flex flex-1 flex-col gap-2 p-3">
        <h3 className="line-clamp-2 min-h-10 text-sm leading-5 font-medium group-hover:text-accent">
          {product.name}
        </h3>

        <div className="flex flex-wrap gap-1">
          {product.platforms.map((slug) => (
            <PlatformBadge key={slug} slug={slug} />
          ))}
        </div>

        <div className="mt-auto pt-1">
          {product.lowest_price_cents === null ? (
            <span className="text-sm font-medium text-muted">Out of stock</span>
          ) : (
            <>
              <div className="flex items-center gap-2 text-xs text-muted">
                From <DiscountBadge percent={product.discount_percent} />
              </div>
              <Price cents={product.lowest_price_cents} retailCents={product.retail_price_cents} />
            </>
          )}
        </div>
      </div>
    </Link>
  )
}

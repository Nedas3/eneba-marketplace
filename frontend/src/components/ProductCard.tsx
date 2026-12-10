import { Link } from 'react-router'
import { usePlatformName } from '../lib/catalog'
import { cn } from '../lib/cn'
import { formatPrice } from '../lib/format'
import type { ProductListItem } from '../lib/types'
import { DiscountBadge } from './DiscountBadge'

/**
 * Store/homepage tile. Covers are Steam header images (460×215 with the title
 * in them), so the card keeps their wide ratio instead of cropping square.
 * Platforms sit on a strip along the bottom of the image.
 */
export function ProductCard({ product }: { product: ProductListItem }) {
  const discounted = product.retail_price_cents > (product.lowest_price_cents ?? Infinity)

  return (
    <Link
      to={`/product/${product.slug}`}
      className="group flex flex-col overflow-hidden rounded-sm border border-white/15 bg-deep shadow-card transition duration-150 hover:-translate-y-0.5 hover:border-accent/70"
    >
      <div className="relative aspect-[460/215] bg-deep">
        {product.cover_image_url && (
          <img
            src={product.cover_image_url}
            alt=""
            loading="lazy"
            className={cn('size-full object-cover', !product.in_stock && 'opacity-40 grayscale')}
          />
        )}
        {product.platforms.length > 0 && (
          <p className="absolute inset-x-0 bottom-0 truncate bg-deep/80 px-2 py-0.5 text-center text-[11px] font-medium">
            {product.platforms.map((slug, i) => (
              <span key={slug}>
                {i > 0 && ' · '}
                <PlatformName slug={slug} />
              </span>
            ))}
          </p>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-2 p-3">
        <h3 className="line-clamp-2 min-h-10 text-sm leading-5 font-bold group-hover:text-accent">{product.name}</h3>

        <div className="mt-auto">
          {product.lowest_price_cents === null ? (
            <span className="text-sm font-medium text-muted">Out of stock</span>
          ) : (
            <>
              <p className="flex flex-wrap items-baseline gap-x-1.5 text-xs text-muted">
                From
                {discounted && <s>{formatPrice(product.retail_price_cents)}</s>}
                <DiscountBadge percent={product.discount_percent} />
              </p>
              <p className="text-xl font-bold">{formatPrice(product.lowest_price_cents)}</p>
            </>
          )}
        </div>
      </div>
    </Link>
  )
}

function PlatformName({ slug }: { slug: string }) {
  return <>{usePlatformName(slug)}</>
}

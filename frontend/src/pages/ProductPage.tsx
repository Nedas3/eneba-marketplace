import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { DiscountBadge } from '../components/DiscountBadge'
import { Price } from '../components/Price'
import { ProductCard } from '../components/ProductCard'
import { ServerWakeNotice } from '../components/ServerWakeNotice'
import { Skeleton } from '../components/Skeleton'
import { Description } from '../components/product/Description'
import { Gallery } from '../components/product/Gallery'
import { OfferList } from '../components/product/OfferList'
import { ApiError } from '../lib/api'
import { useProduct, useTypeLabel } from '../lib/catalog'
import { formatDate } from '../lib/format'
import type { ProductDetail } from '../lib/types'

export function ProductPage() {
  const { slug = '' } = useParams()
  const product = useProduct(slug)

  if (product.isPending) {
    return (
      <div className="space-y-4">
        <ServerWakeNotice loading />
        <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
          <Skeleton className="aspect-video" />
          <Skeleton className="h-64" />
        </div>
      </div>
    )
  }

  if (product.isError) {
    const notFound = product.error instanceof ApiError && product.error.status === 404
    return (
      <section className="space-y-4">
        <h1 className="text-2xl font-bold">{notFound ? 'Product not found' : 'Could not load this product'}</h1>
        {notFound ? (
          <Link to="/store" className="text-accent hover:underline">
            Browse the store
          </Link>
        ) : (
          <button type="button" onClick={() => product.refetch()} className="text-accent hover:underline">
            Try again
          </button>
        )}
      </section>
    )
  }

  return <ProductView product={product.data} />
}

function ProductView({ product }: { product: ProductDetail }) {
  const typeLabel = useTypeLabel(product.type)

  return (
    <article className="space-y-10">
      <title>{`${product.name} | playkeys`}</title>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Gallery name={product.name} cover={product.cover_image_url} screenshots={product.screenshots} />

        <aside className="space-y-4 self-start rounded-md bg-deep p-6 shadow-card">
          <p className="text-xs font-medium tracking-wide text-muted uppercase">{typeLabel}</p>
          <h1 className="text-2xl leading-tight font-bold">{product.name}</h1>
          {product.parent && (
            <p className="text-sm">
              Requires the base game{' '}
              <Link to={`/product/${product.parent.slug}`} className="font-medium text-accent hover:underline">
                {product.parent.name}
              </Link>
            </p>
          )}
          {product.short_description && <p className="text-sm leading-6 text-muted">{product.short_description}</p>}

          <div className="border-t border-line pt-4">
            {product.lowest_price_cents === null ? (
              <p className="text-lg font-bold text-muted">Out of stock</p>
            ) : (
              <>
                <p className="flex items-center gap-2 text-xs text-muted">
                  From {product.offers.length} {product.offers.length === 1 ? 'seller' : 'sellers'}
                  <DiscountBadge percent={product.discount_percent} />
                </p>
                <Price cents={product.lowest_price_cents} retailCents={product.retail_price_cents} className="mt-1" />
                <a
                  href="#offers"
                  className="mt-4 flex h-11 items-center justify-center rounded-md bg-accent text-sm font-bold text-on-accent hover:bg-accent-hover"
                >
                  Compare offers
                </a>
              </>
            )}
          </div>
        </aside>
      </div>

      <section id="offers" className="scroll-mt-4 space-y-4">
        <h2 className="text-xl font-bold">Offers</h2>
        {product.offers.length > 0 ? (
          <OfferList product={product} offers={product.offers} />
        ) : (
          <p className="rounded-md bg-raised px-4 py-3 text-sm">No seller has keys for this product right now.</p>
        )}
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        {product.description && (
          <section className="space-y-3">
            <h2 className="text-xl font-bold">About</h2>
            <Description text={product.description} />
          </section>
        )}

        <section className="space-y-3">
          <h2 className="text-xl font-bold">Details</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            <Detail label="Developer">{product.developer}</Detail>
            <Detail label="Publisher">{product.publisher}</Detail>
            <Detail label="Release date">{product.release_date && formatDate(product.release_date)}</Detail>
            <Detail label="Metacritic">{product.metacritic}</Detail>
            <Detail label="Genres">
              {product.genres.length > 0 && (
                <span className="flex flex-wrap gap-x-2">
                  {product.genres.map((genre) => (
                    <Link key={genre.slug} to={`/store?genre=${genre.slug}`} className="-my-3 inline-block py-3 text-accent hover:underline">
                      {genre.name}
                    </Link>
                  ))}
                </span>
              )}
            </Detail>
          </dl>
        </section>
      </div>

      {product.dlcs.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xl font-bold">DLCs and add-ons</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {product.dlcs.map((dlc) => (
              <ProductCard key={dlc.id} product={dlc} />
            ))}
          </div>
        </section>
      )}
    </article>
  )
}

/** One "label: value" row; skipped when the value is missing. */
function Detail({ label, children }: { label: string; children: ReactNode }) {
  if (children === null || children === undefined || children === false || children === '') return null

  return (
    <>
      <dt className="text-muted">{label}</dt>
      <dd>{children}</dd>
    </>
  )
}

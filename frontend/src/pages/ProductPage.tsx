import type { ReactNode } from 'react'
import { Notice } from '../components/Notice'
import { Link, useParams } from 'react-router'
import { DiscountBadge } from '../components/DiscountBadge'
import { ProductCard } from '../components/ProductCard'
import { ServerWakeNotice } from '../components/ServerWakeNotice'
import { Skeleton } from '../components/Skeleton'
import { Description } from '../components/product/Description'
import { Gallery } from '../components/product/Gallery'
import { KeyFacts } from '../components/product/KeyFacts'
import { OfferList } from '../components/product/OfferList'
import { AddToCartButton } from '../components/cart/AddToCartButton'
import { ApiError } from '../lib/api'
import { useProduct, useTypeLabel } from '../lib/catalog'
import { formatDate, formatPrice } from '../lib/format'
import { bestOffer, offerSnapshot } from '../lib/offerSnapshot'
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
          <Link to="/store" className="-my-3 inline-block py-3 text-accent hover:underline">
            Browse the store
          </Link>
        ) : (
          <Notice tone="error" error={product.error} onRetry={() => product.refetch()}>
            This product page didn't load.
          </Notice>
        )}
      </section>
    )
  }

  return <ProductView product={product.data} />
}

function ProductView({ product }: { product: ProductDetail }) {
  const typeLabel = useTypeLabel(product.type)
  const best = bestOffer(product.offers)

  return (
    <article className="space-y-10">
      <title>{`${product.name} | playkeys`}</title>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-[auto_1fr]">
        {/* Phones: gallery, buy panel, facts. Wider: the panel spans both rows on the right. */}
        <Gallery name={product.name} cover={product.cover_image_url} screenshots={product.screenshots} />

        <aside
          aria-label="Buy"
          className="space-y-4 self-start rounded-sm bg-deep p-6 shadow-card lg:col-start-2 lg:row-span-2 lg:row-start-1"
        >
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

          <div className="space-y-3 border-t border-line pt-4">
            {best ? (
              <>
                <p className="text-xs font-bold tracking-wide text-accent uppercase">Best offer</p>
                <div>
                  <p className="text-3xl font-bold">{formatPrice(best.price_cents)}</p>
                  {product.retail_price_cents > best.price_cents && (
                    <p className="flex items-baseline gap-1.5 text-xs text-muted">
                      Retail <s>{formatPrice(product.retail_price_cents)}</s>
                      <DiscountBadge percent={product.discount_percent} />
                    </p>
                  )}
                  <p className="mt-1 text-xs text-muted">
                    Sold by <span className="font-medium text-text">{best.seller.name}</span> ·{' '}
                    {best.platform.name} · {best.region.name}
                  </p>
                </div>
                <AddToCartButton offer={offerSnapshot(product, best)} wide />
                {product.offers.length > 1 && (
                  <a
                    href="#offers"
                    className="flex h-11 items-center justify-center rounded-sm bg-surface text-sm font-medium text-accent hover:bg-raised"
                  >
                    Compare all {product.offers.length} offers
                  </a>
                )}
              </>
            ) : (
              <p className="text-lg font-bold text-muted">Out of stock</p>
            )}
          </div>
        </aside>
        {product.offers.length > 0 && <KeyFacts offers={product.offers} />}
      </div>

      <section id="offers" className="scroll-mt-4 space-y-4">
        <h2 className="text-2xl font-bold">
          {product.offers.length > 0 && <span className="text-success">{product.offers.length}</span>}{' '}
          {product.offers.length === 1 ? 'offer' : 'offers'}
        </h2>
        {product.offers.length > 0 ? (
          <OfferList product={product} offers={product.offers} />
        ) : (
          <Notice>No seller has keys for this product right now.</Notice>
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

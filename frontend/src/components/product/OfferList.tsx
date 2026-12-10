import { useSearchParams } from 'react-router'
import { cn } from '../../lib/cn'
import { formatPrice } from '../../lib/format'
import type { NamedRef, Offer, ProductDetail } from '../../lib/types'
import { AddToCartButton } from '../cart/AddToCartButton'

/** The product fields a cart line keeps a copy of. */
type CartProduct = Pick<ProductDetail, 'slug' | 'name' | 'type' | 'cover_image_url'>

/** Below this many keys the offer says "Only N left". */
const LOW_STOCK = 3

/**
 * Every seller's offer, cheapest first, with platform/region choice. The choice
 * is kept in the URL (?platform=steam&region=europe) like the store filters.
 */
export function OfferList({ product, offers }: { product: CartProduct; offers: Offer[] }) {
  const [searchParams, setSearchParams] = useSearchParams()

  const platforms = unique(offers.map((offer) => offer.platform))
  const regions = unique(offers.map((offer) => offer.region))
  // Ignore a choice from the URL that this product doesn't have.
  const platform = platforms.some((p) => p.slug === searchParams.get('platform')) ? searchParams.get('platform') : null
  const region = regions.some((r) => r.slug === searchParams.get('region')) ? searchParams.get('region') : null

  const shown = offers.filter(
    (offer) => (!platform || offer.platform.slug === platform) && (!region || offer.region.slug === region),
  )

  function choose(key: 'platform' | 'region', value: string | null) {
    const next = new URLSearchParams(searchParams)
    if (value) next.set(key, value)
    else next.delete(key)
    // replace: choosing a platform shouldn't add a back-button step
    setSearchParams(next, { replace: true, preventScrollReset: true })
  }

  return (
    <div className="space-y-4">
      <Choice label="Platform" options={platforms} value={platform} onChange={(v) => choose('platform', v)} />
      <Choice label="Region" options={regions} value={region} onChange={(v) => choose('region', v)} />

      {shown.length === 0 ? (
        <p className="rounded-md bg-raised px-4 py-3 text-sm">No offers for this platform and region.</p>
      ) : (
        <ul className="space-y-2" aria-label="Offers">
          {shown.map((offer, index) => (
            <OfferRow key={offer.id} product={product} offer={offer} best={index === 0} />
          ))}
        </ul>
      )}
    </div>
  )
}

function OfferRow({ product, offer, best }: { product: CartProduct; offer: Offer; best: boolean }) {
  return (
    <li className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-md bg-raised px-4 py-3">
      <div className="min-w-0 flex-1 sm:min-w-40">
        <p className="flex items-center gap-2 font-bold">
          {offer.seller.name}
          {best && (
            <span className="rounded-sm bg-success px-1.5 py-0.5 text-xs leading-none whitespace-nowrap text-deep">Best price</span>
          )}
        </p>
        <p className="text-xs text-muted">
          <span aria-label={`Rating ${offer.seller.rating} out of 5`}>★ {offer.seller.rating.toFixed(2)}</span> ·{' '}
          {offer.seller.completed_sales.toLocaleString('en-IE')} sales
        </p>
      </div>
      <div className="flex shrink-0 gap-1 text-xs text-muted">
        <span className="rounded-sm bg-white/10 px-1.5 py-0.5">{offer.platform.name}</span>
        <span className="rounded-sm bg-white/10 px-1.5 py-0.5">{offer.region.name}</span>
      </div>
      <div className="flex w-full items-center gap-4 sm:w-auto sm:gap-6">
        <p
          className={cn(
            'flex-1 text-xs whitespace-nowrap sm:w-24 sm:flex-none',
            offer.stock <= LOW_STOCK ? 'text-accent' : 'text-success',
          )}
        >
          {offer.stock <= LOW_STOCK ? `Only ${offer.stock} left` : 'In stock'}
        </p>
        <p className="w-24 text-right text-xl font-bold">{formatPrice(offer.price_cents)}</p>
        <AddToCartButton
          offer={{
            offer_id: offer.id,
            price_cents: offer.price_cents,
            stock: offer.stock,
            product: {
              slug: product.slug,
              name: product.name,
              type: product.type,
              cover_image_url: product.cover_image_url,
            },
            seller: { name: offer.seller.name, rating: offer.seller.rating },
            platform: offer.platform,
            region: offer.region,
          }}
        />
      </div>
    </li>
  )
}

/** "All / Steam / PlayStation" toggle; hidden when there is nothing to choose. */
function Choice({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: NamedRef[]
  value: string | null
  onChange: (value: string | null) => void
}) {
  if (options.length < 2) return null

  const button = (text: string, selected: boolean, next: string | null) => (
    <button
      key={next ?? 'all'}
      type="button"
      aria-pressed={selected}
      onClick={() => onChange(next)}
      className={cn(
        'h-11 rounded-md px-3 text-sm font-medium transition-colors sm:h-9',
        selected ? 'bg-accent text-on-accent' : 'bg-raised hover:bg-surface',
      )}
    >
      {text}
    </button>
  )

  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-2">
      <span className="w-20 text-sm text-muted">{label}</span>
      {button('All', value === null, null)}
      {options.map((option) => button(option.name, value === option.slug, option.slug))}
    </div>
  )
}

function unique(refs: NamedRef[]): NamedRef[] {
  return [...new Map(refs.map((ref) => [ref.slug, ref])).values()].sort((a, b) => a.name.localeCompare(b.name))
}

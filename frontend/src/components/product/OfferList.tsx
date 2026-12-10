import { useSearchParams } from 'react-router'
import { cn } from '../../lib/cn'
import { formatPrice } from '../../lib/format'
import { offerSnapshot, type CartProduct } from '../../lib/offerSnapshot'
import type { NamedRef, Offer } from '../../lib/types'
import { AddToCartButton } from '../cart/AddToCartButton'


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
    <li className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-sm border border-line bg-deep px-4 py-4">
      <span
        aria-hidden
        className="hidden size-11 shrink-0 items-center justify-center rounded-full bg-raised text-lg font-bold sm:flex"
      >
        {offer.seller.name.charAt(0).toUpperCase()}
      </span>
      <div className="min-w-0 flex-1 sm:min-w-40">
        <p className="flex items-center gap-2 font-bold">
          {offer.seller.name}
          {best && (
            <span className="rounded-full border border-success px-2 py-0.5 text-xs leading-none whitespace-nowrap text-success">
              Best price
            </span>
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
      <div className="flex w-full items-center gap-3 sm:w-auto sm:gap-6">
        <p
          className={cn(
            'flex-1 text-xs whitespace-nowrap sm:w-24 sm:flex-none',
            offer.stock <= LOW_STOCK ? 'text-accent' : 'text-success',
          )}
        >
          {offer.stock <= LOW_STOCK ? `Only ${offer.stock} left` : 'In stock'}
        </p>
        <p className="text-right text-2xl font-bold sm:w-28">{formatPrice(offer.price_cents)}</p>
        <AddToCartButton offer={offerSnapshot(product, offer)} />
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
        'h-11 rounded-full px-4 text-sm font-medium transition-colors sm:h-9',
        selected ? 'bg-accent text-on-accent' : 'bg-deep hover:bg-surface',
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

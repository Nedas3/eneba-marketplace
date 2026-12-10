import type { OfferSnapshot } from './guestCart'
import type { Offer, ProductDetail } from './types'

/** The product fields a cart line keeps a copy of. */
export type CartProduct = Pick<ProductDetail, 'slug' | 'name' | 'type' | 'cover_image_url'>

/** What the cart stores about an offer when it is added. */
export function offerSnapshot(product: CartProduct, offer: Offer): OfferSnapshot {
  return {
    offer_id: offer.id,
    price_cents: offer.price_cents,
    stock: offer.stock,
    product: { slug: product.slug, name: product.name, type: product.type, cover_image_url: product.cover_image_url },
    seller: { name: offer.seller.name, rating: offer.seller.rating },
    platform: offer.platform,
    region: offer.region,
  }
}

/** The cheapest offer that still has keys (offers come cheapest first, but don't rely on it). */
export function bestOffer(offers: Offer[]): Offer | undefined {
  return offers.filter((offer) => offer.stock > 0).sort((a, b) => a.price_cents - b.price_cents)[0]
}

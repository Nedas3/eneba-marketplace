import type { CartLine, NamedRef, ProductType } from './types'

/**
 * The cart of a visitor who isn't logged in, kept in localStorage. Each line
 * keeps a copy of the offer's details from when it was added, so the cart page
 * works without the API. Prices may be out of date; that's fine because
 * checkout needs a login, and after login the server cart (live prices) takes over.
 *
 * Anything read back is checked: a broken value, an old format or a value
 * edited by hand resets the cart to empty instead of crashing the site.
 */
export const GUEST_CART_KEY = 'playkeys.cart'
const VERSION = 1

/** Same limits as the API (CartService::MAX_QUANTITY, MAX_MERGE_ITEMS). */
export const MAX_QUANTITY = 10
export const MAX_GUEST_LINES = 50

export type GuestCartLine = Omit<CartLine, 'line_total_cents' | 'available'>
/** What the product page knows about an offer when it is added. */
export type OfferSnapshot = Omit<GuestCartLine, 'quantity'>

const EMPTY: GuestCartLine[] = []
const PRODUCT_TYPES: ProductType[] = ['game', 'dlc', 'gift_card', 'subscription']

type Fields = Record<string, unknown>
const isObject = (value: unknown): value is Fields => typeof value === 'object' && value !== null && !Array.isArray(value)
const isCount = (value: unknown, min: number, max = Number.MAX_SAFE_INTEGER) =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max
const isText = (value: unknown) => typeof value === 'string' && value.length > 0
const isRef = (value: unknown): value is NamedRef => isObject(value) && isText(value.slug) && isText(value.name)

function isGuestLine(value: unknown): value is GuestCartLine {
  if (!isObject(value)) return false
  const { product, seller } = value
  return (
    isCount(value.offer_id, 1) &&
    isCount(value.quantity, 1, MAX_QUANTITY) &&
    isCount(value.price_cents, 0) &&
    isCount(value.stock, 0) &&
    isObject(product) &&
    isText(product.slug) &&
    isText(product.name) &&
    PRODUCT_TYPES.includes(product.type as ProductType) &&
    (product.cover_image_url === null || typeof product.cover_image_url === 'string') &&
    isObject(seller) &&
    isText(seller.name) &&
    typeof seller.rating === 'number' &&
    isRef(value.platform) &&
    isRef(value.region)
  )
}

/** The stored value, or an empty cart if it is missing, broken or in another format. */
export function parseGuestCart(raw: string | null): GuestCartLine[] {
  if (raw === null) return EMPTY
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return EMPTY
  }
  if (!isObject(data) || data.version !== VERSION || !Array.isArray(data.items)) return EMPTY
  if (data.items.length > MAX_GUEST_LINES || !data.items.every(isGuestLine)) return EMPTY
  const ids = new Set(data.items.map((line) => line.offer_id))
  return ids.size === data.items.length ? data.items : EMPTY
}

// A tiny store for useSyncExternalStore: localStorage is the source of truth,
// and changes made in other tabs arrive through the "storage" event.
const listeners = new Set<() => void>()
let memoryRaw: string | null = null // used when localStorage is blocked
let cachedRaw: string | null = null
let cachedItems = EMPTY

function readRaw(): string | null {
  try {
    return localStorage.getItem(GUEST_CART_KEY)
  } catch {
    return memoryRaw
  }
}

export function getGuestCart(): GuestCartLine[] {
  const raw = readRaw()
  if (raw === cachedRaw) return cachedItems
  const items = parseGuestCart(raw)
  if (raw !== null && items === EMPTY) {
    // Broken value: remove it so it isn't parsed again. No listeners are
    // called here because this runs during render.
    try {
      localStorage.removeItem(GUEST_CART_KEY)
    } catch {
      memoryRaw = null
    }
    cachedRaw = null
  } else {
    cachedRaw = raw
  }
  cachedItems = items
  return items
}

export function setGuestCart(items: GuestCartLine[]): void {
  const raw = items.length === 0 ? null : JSON.stringify({ version: VERSION, items })
  memoryRaw = raw
  try {
    if (raw === null) localStorage.removeItem(GUEST_CART_KEY)
    else localStorage.setItem(GUEST_CART_KEY, raw)
  } catch {
    // storage blocked: the cart lasts until the tab closes
  }
  listeners.forEach((listener) => listener())
}

export function subscribeGuestCart(listener: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === GUEST_CART_KEY || event.key === null) listener()
  }
  listeners.add(listener)
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

export const emptyGuestCart = (): GuestCartLine[] => EMPTY

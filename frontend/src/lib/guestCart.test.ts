import { afterEach, describe, expect, it } from 'vitest'
import { GUEST_CART_KEY, getGuestCart, parseGuestCart, setGuestCart, type GuestCartLine } from './guestCart'

const line = (offerId: number, overrides: Partial<GuestCartLine> = {}): GuestCartLine => ({
  offer_id: offerId,
  quantity: 1,
  price_cents: 1999,
  stock: 5,
  product: { slug: 'elden-ring', name: 'ELDEN RING', type: 'game', cover_image_url: null },
  seller: { name: 'NordicKeys', rating: 4.8 },
  platform: { slug: 'steam', name: 'Steam' },
  region: { slug: 'global', name: 'Global' },
  ...overrides,
})

const stored = (items: unknown, version: unknown = 1) => JSON.stringify({ version, items })

describe('guest cart storage', () => {
  afterEach(() => localStorage.clear())

  it('reads back a valid cart', () => {
    const items = [line(1), line(2, { quantity: 10 })]
    expect(parseGuestCart(stored(items))).toEqual(items)
    expect(parseGuestCart(null)).toEqual([])
  })

  it.each([
    ['not JSON', '{oops'],
    ['an old format (plain list)', JSON.stringify([line(1)])],
    ['another version', stored([line(1)], 2)],
    ['items that are not a list', stored({ 1: line(1) })],
    ['a quantity of 0', stored([line(1, { quantity: 0 })])],
    ['a quantity above 10', stored([line(1, { quantity: 11 })])],
    ['a price as text', stored([line(1, { price_cents: '19.99' as unknown as number })])],
    ['an unknown product type', stored([line(1, { product: { ...line(1).product, type: 'car' as 'game' } })])],
    ['a missing seller', stored([{ ...line(1), seller: undefined }])],
    ['the same offer twice', stored([line(1), line(1)])],
    ['more than 50 lines', stored(Array.from({ length: 51 }, (_, i) => line(i + 1)))],
    ['null', 'null'],
  ])('resets to an empty cart for %s', (_, raw) => {
    expect(parseGuestCart(raw)).toEqual([])
  })

  it('removes a broken value from storage and keeps working', () => {
    localStorage.setItem(GUEST_CART_KEY, '{oops')

    expect(getGuestCart()).toEqual([])
    expect(localStorage.getItem(GUEST_CART_KEY)).toBeNull()

    setGuestCart([line(3)])
    expect(getGuestCart()).toEqual([line(3)])
    expect(JSON.parse(localStorage.getItem(GUEST_CART_KEY)!)).toEqual({ version: 1, items: [line(3)] })
  })

  it('returns the same array until the cart changes (needed by useSyncExternalStore)', () => {
    setGuestCart([line(1)])
    expect(getGuestCart()).toBe(getGuestCart())
    setGuestCart([])
    expect(localStorage.getItem(GUEST_CART_KEY)).toBeNull()
  })
})

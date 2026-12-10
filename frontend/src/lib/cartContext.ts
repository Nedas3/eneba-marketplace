import { createContext, use } from 'react'
import { ApiError } from './api'
import type { OfferSnapshot } from './guestCart'
import type { CartLine } from './types'

/** added, or why nothing changed: already at the quantity limit, or the guest cart is full. */
export type AddResult = 'added' | 'limit' | 'full'

export interface CartContextValue {
  /** loading until the login check (and a pending guest-cart merge) is done. */
  status: 'loading' | 'ready' | 'error'
  isGuest: boolean
  items: CartLine[]
  /** Number of keys in the cart. */
  count: number
  /** Total of the lines that can be bought. */
  total_cents: number
  add: (offer: OfferSnapshot) => Promise<AddResult>
  setQuantity: (offerId: number, quantity: number) => Promise<void>
  remove: (offerId: number) => Promise<void>
  /** Guest items that couldn't be added to the account cart at login. */
  notices: string[]
  dismissNotices: () => void
}

export const CartContext = createContext<CartContextValue | null>(null)

export function useCart(): CartContextValue {
  const value = use(CartContext)
  if (!value) throw new Error('useCart must be used inside CartProvider')
  return value
}

/** Count and total for a list of lines (the API computes the same for the server cart). */
export function summarize(items: CartLine[]): { items: CartLine[]; count: number; total_cents: number } {
  return {
    items,
    count: items.reduce((sum, line) => sum + line.quantity, 0),
    total_cents: items.reduce((sum, line) => sum + (line.available ? line.line_total_cents : 0), 0),
  }
}

/** A message for a failed cart change ("Only 2 left." comes from the server). */
export function cartErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 422) {
    return error.fieldErrors.quantity ?? error.serverMessage ?? 'This change is not possible.'
  }
  if (error instanceof ApiError && error.status === 404) return 'This offer is no longer sold.'
  return 'Could not reach the server. Please try again.'
}

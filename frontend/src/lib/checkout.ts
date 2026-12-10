import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { ApiError, apiRequest } from './api'
import { useAuth } from './authContext'
import { formatPrice } from './format'
import type { OrderPageState } from '../pages/OrderPage'
import type { Cart, CartLine, CheckoutChange, CheckoutConflict, Order } from './types'
import { failureReason } from './errors'

/** Test payment methods of the fake provider (like Stripe's test cards). */
export type PaymentMethod = 'test_success' | 'test_card_declined' | 'test_insufficient_funds'

export type CheckoutState =
  | { kind: 'idle' }
  | { kind: 'working' }
  | { kind: 'declined'; message: string }
  | { kind: 'changed'; changes: string[] }
  | { kind: 'expired'; message: string }
  | { kind: 'error'; message: string }

/** A random id for one checkout attempt, sent as Idempotency-Key. */
export function newAttemptKey(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export function describeChange(change: CheckoutChange): string {
  switch (change.type) {
    case 'cart_changed':
      return 'Your cart changed in another tab or window.'
    case 'price_changed':
      return `${change.product_name}: price changed from ${formatPrice(change.old_price_cents)} to ${formatPrice(change.new_price_cents)}`
    case 'out_of_stock':
      return change.available === 0
        ? `${change.product_name}: sold out`
        : `${change.product_name}: only ${change.available} ${change.available === 1 ? 'key' : 'keys'} left (you had ${change.requested})`
  }
}

const isConflict = (body: unknown): body is CheckoutConflict =>
  typeof body === 'object' && body !== null && Array.isArray((body as CheckoutConflict).changes)

/**
 * Checkout, then payment. One attempt key per attempt: a retry after a network
 * error reuses it, so the server returns the same order instead of making a
 * second one. A new key is used once an attempt has ended (declined, expired,
 * or the cart changed and has to be reviewed again).
 */
export function useCheckout() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [state, setState] = useState<CheckoutState>({ kind: 'idle' })
  const attemptKey = useRef<string | null>(null)
  const busy = useRef(false) // blocks a second click before the button re-renders as disabled

  async function pay(lines: CartLine[], method: PaymentMethod) {
    if (busy.current) return
    busy.current = true
    attemptKey.current ??= newAttemptKey()
    setState({ kind: 'working' })

    try {
      const placed = await apiRequest<{ data: Order }>('/checkout', {
        method: 'POST',
        headers: { 'Idempotency-Key': attemptKey.current },
        body: {
          items: lines.map(({ offer_id, quantity, price_cents }) => ({ offer_id, quantity, price_cents })),
        },
      })
      const paid = await apiRequest<{ data: Order }>(`/orders/${placed.data.id}/pay`, {
        method: 'POST',
        body: { payment_method: method },
      })
      attemptKey.current = null
      // The server removed the bought offers from the cart.
      void queryClient.invalidateQueries({ queryKey: ['cart'] })
      void queryClient.invalidateQueries({ queryKey: ['orders'] })
      navigate(`/orders/${paid.data.id}`, { state: { justPaid: true } satisfies OrderPageState })
    } catch (error) {
      const next = describeFailure(error)
      if (next.kind !== 'error' || (error instanceof ApiError && error.status === 422)) attemptKey.current = null
      if (next.kind === 'changed' && error instanceof ApiError && isConflict(error.body) && user) {
        queryClient.setQueryData<Cart>(['cart', user.id], error.body.cart)
      }
      setState(next)
    } finally {
      busy.current = false
    }
  }

  return { state, pay }
}

function describeFailure(error: unknown): CheckoutState {
  if (error instanceof ApiError) {
    if (error.status === 409 && isConflict(error.body)) {
      return { kind: 'changed', changes: error.body.changes.map(describeChange) }
    }
    if (error.status === 402) {
      return { kind: 'declined', message: `${error.serverMessage ?? 'The payment was declined.'} No money was taken.` }
    }
    if (error.status === 409) {
      return { kind: 'expired', message: error.serverMessage ?? 'This order can no longer be paid. Please try again.' }
    }
    if (error.status === 422) return { kind: 'error', message: 'Your order could not be placed. Please try again.' }
    if (error.status === 401) return { kind: 'idle' } // logged out; the page sends the user to log in
  }
  return { kind: 'error', message: failureReason(error) }
}

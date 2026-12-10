import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { cartErrorMessage, useCart } from '../../lib/cartContext'
import { MAX_GUEST_LINES, MAX_QUANTITY, type OfferSnapshot } from '../../lib/guestCart'
import { Button } from '../Button'

type State = { kind: 'idle' | 'adding' | 'added' } | { kind: 'message'; text: string }

/** Adds one key of an offer (or one more if it's already in the cart). */
export function AddToCartButton({ offer }: { offer: OfferSnapshot }) {
  const cart = useCart()
  const [state, setState] = useState<State>({ kind: 'idle' })

  // "Added ✓" turns back into "Add to cart" after a moment.
  useEffect(() => {
    if (state.kind !== 'added') return
    const timer = setTimeout(() => setState({ kind: 'idle' }), 2500)
    return () => clearTimeout(timer)
  }, [state])

  async function add() {
    setState({ kind: 'adding' })
    try {
      const result = await cart.add(offer)
      if (result === 'added') setState({ kind: 'added' })
      else if (result === 'full') setState({ kind: 'message', text: `Your cart is full (${MAX_GUEST_LINES} offers).` })
      else {
        const text =
          offer.stock <= MAX_QUANTITY
            ? `All ${offer.stock} available keys are in your cart.`
            : `You can buy up to ${MAX_QUANTITY} keys per offer.`
        setState({ kind: 'message', text })
      }
    } catch (error) {
      setState({ kind: 'message', text: cartErrorMessage(error) })
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-3">
        {state.kind === 'added' && (
          <Link to="/cart" className="text-sm font-medium text-accent hover:underline">
            View cart
          </Link>
        )}
        <Button onClick={add} disabled={cart.status !== 'ready' || state.kind === 'adding'} className="w-32">
          {state.kind === 'adding' ? 'Adding…' : state.kind === 'added' ? 'Added ✓' : 'Add to cart'}
        </Button>
      </div>
      <p role="status" className="text-xs text-muted">
        {state.kind === 'message' ? state.text : ''}
      </p>
    </div>
  )
}

import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { cartErrorMessage, useCart } from '../../lib/cartContext'
import { MAX_GUEST_LINES, MAX_QUANTITY, type OfferSnapshot } from '../../lib/guestCart'
import { cn } from '../../lib/cn'
import { Button } from '../Button'

type State = { kind: 'idle' | 'adding' | 'added' } | { kind: 'message'; text: string }

/** Adds one key of an offer (or one more if it's already in the cart). */
/** `wide`: fills its container (product page buy panel). */
export function AddToCartButton({ offer, wide = false }: { offer: OfferSnapshot; wide?: boolean }) {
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
    <div className={cn('flex flex-col gap-1', wide ? 'items-stretch' : 'items-end')}>
      <div className={cn('flex items-center gap-3', wide && 'flex-row-reverse')}>
        {state.kind === 'added' && (
          <Link to="/cart" className="flex h-11 items-center text-sm font-medium text-accent hover:underline">
            View cart
          </Link>
        )}
        <Button onClick={add} disabled={cart.status !== 'ready' || state.kind === 'adding'} className={wide ? 'flex-1' : 'w-32'}>
          {state.kind === 'adding' ? 'Adding…' : state.kind === 'added' ? 'Added ✓' : 'Add to cart'}
        </Button>
      </div>
      <p role="status" className="text-xs text-muted">
        {state.kind === 'message' ? state.text : ''}
      </p>
    </div>
  )
}

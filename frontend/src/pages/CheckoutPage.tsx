import { useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../components/Button'
import { ServerWakeNotice } from '../components/ServerWakeNotice'
import { Skeleton } from '../components/Skeleton'
import { useCart } from '../lib/cartContext'
import { useCheckout, type CheckoutState, type PaymentMethod } from '../lib/checkout'
import { formatPrice } from '../lib/format'

const METHODS: { value: PaymentMethod; label: string; hint: string }[] = [
  { value: 'test_success', label: 'Payment succeeds', hint: 'You get your keys right away.' },
  { value: 'test_card_declined', label: 'Card declined', hint: 'The bank refuses the payment.' },
  { value: 'test_insufficient_funds', label: 'Insufficient funds', hint: 'The card has too little money.' },
]

/** Protected (see router): review the cart, pick a test payment outcome, pay. */
export function CheckoutPage() {
  const cart = useCart()
  const { state, pay } = useCheckout()
  const [method, setMethod] = useState<PaymentMethod>('test_success')
  const working = state.kind === 'working'

  if (cart.status === 'loading') {
    return (
      <section className="space-y-4">
        <title>Checkout | playkeys</title>
        <h1 className="text-2xl font-bold">Checkout</h1>
        <ServerWakeNotice loading />
        <Skeleton className="h-40" />
      </section>
    )
  }

  if (cart.status === 'error') {
    return (
      <section className="space-y-4">
        <title>Checkout | playkeys</title>
        <h1 className="text-2xl font-bold">Checkout</h1>
        <p role="alert" className="rounded-md bg-raised px-4 py-3 text-sm">
          Couldn't load your cart.{' '}
          <button type="button" onClick={() => window.location.reload()} className="font-medium text-accent hover:underline">
            Try again
          </button>
        </p>
      </section>
    )
  }

  if (cart.items.length === 0) {
    return (
      <section className="space-y-4">
        <title>Checkout | playkeys</title>
        <h1 className="text-2xl font-bold">Checkout</h1>
        <p className="text-muted">Your cart is empty.</p>
        <Link to="/store" className="font-medium text-accent hover:underline">
          Browse the store
        </Link>
      </section>
    )
  }

  const blocked = cart.items.some((line) => !line.available)

  return (
    <section className="space-y-6">
      <title>Checkout | playkeys</title>
      <h1 className="text-2xl font-bold">Checkout</h1>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-3">
          <h2 className="text-lg font-bold">Review your order</h2>
          <ul aria-label="Order review" className="divide-y divide-line rounded-md bg-raised">
            {cart.items.map((line) => (
              <li key={line.offer_id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{line.product.name}</p>
                  <p className="text-xs text-muted">
                    {line.platform.name} · {line.region.name} · Sold by {line.seller.name}
                  </p>
                  {!line.available && (
                    <p className="text-xs font-medium text-danger">
                      {line.stock === 0 ? 'Sold out' : `Only ${line.stock} left`}
                    </p>
                  )}
                </div>
                <p className="text-sm text-muted">
                  {line.quantity} × {formatPrice(line.price_cents)}
                </p>
                <p className="w-20 text-right font-bold">{formatPrice(line.line_total_cents)}</p>
              </li>
            ))}
          </ul>
          <Link to="/cart" className="inline-flex h-11 items-center text-sm text-accent hover:underline">
            Edit cart
          </Link>
        </div>

        <aside className="space-y-5 self-start rounded-md bg-deep p-6 shadow-card" aria-label="Payment">
          <dl className="flex items-baseline justify-between">
            <dt className="font-bold">Total</dt>
            <dd className="text-2xl font-bold" data-testid="checkout-total">
              {formatPrice(cart.total_cents)}
            </dd>
          </dl>

          <fieldset className="space-y-3" disabled={working}>
            <legend className="mb-2 flex w-full items-center justify-between">
              <span className="font-bold">Payment</span>
              <span className="rounded-sm bg-accent px-1.5 py-0.5 text-xs font-bold text-on-accent">Test mode</span>
            </legend>
            <p className="text-xs text-muted">No real payment is made. Choose what the test payment should do:</p>
            {METHODS.map((option) => (
              <label
                key={option.value}
                className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md bg-raised px-3 py-2.5 has-checked:outline-2 has-checked:outline-accent"
              >
                <input
                  type="radio"
                  name="payment-method"
                  value={option.value}
                  checked={method === option.value}
                  onChange={() => setMethod(option.value)}
                  className="mt-1 accent-accent"
                />
                <span>
                  <span className="block text-sm font-medium">{option.label}</span>
                  <span className="block text-xs text-muted">{option.hint}</span>
                </span>
              </label>
            ))}
          </fieldset>

          <CheckoutMessage state={state} />

          {blocked ? (
            <p className="text-sm">
              Fix the items marked in your cart first.{' '}
              <Link to="/cart" className="font-medium text-accent hover:underline">
                Go to cart
              </Link>
            </p>
          ) : (
            <Button className="w-full" disabled={working} onClick={() => pay(cart.items, method)}>
              {working ? 'Processing…' : `Pay ${formatPrice(cart.total_cents)}`}
            </Button>
          )}
        </aside>
      </div>
    </section>
  )
}

function CheckoutMessage({ state }: { state: CheckoutState }) {
  if (state.kind === 'idle' || state.kind === 'working') return null

  if (state.kind === 'changed') {
    return (
      <div role="alert" className="space-y-1 rounded-md bg-raised px-3 py-2 text-sm">
        <p className="font-bold">Your cart changed. Please check it and press Pay again.</p>
        <ul className="list-disc pl-5 text-muted">
          {state.changes.map((change) => (
            <li key={change}>{change}</li>
          ))}
        </ul>
      </div>
    )
  }

  return (
    <p role="alert" className="rounded-md bg-raised px-3 py-2 text-sm text-danger">
      {state.message}
    </p>
  )
}

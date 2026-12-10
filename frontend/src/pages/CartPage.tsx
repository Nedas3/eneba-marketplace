import { useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../components/Button'
import { ServerWakeNotice } from '../components/ServerWakeNotice'
import { Skeleton } from '../components/Skeleton'
import { cartErrorMessage, useCart } from '../lib/cartContext'
import { MAX_QUANTITY } from '../lib/guestCart'
import { formatPrice } from '../lib/format'
import { cn } from '../lib/cn'
import type { CartLine } from '../lib/types'

export function CartPage() {
  const cart = useCart()

  if (cart.status === 'loading') {
    return (
      <section className="space-y-4">
        <title>Cart | playkeys</title>
        <h1 className="text-2xl font-bold">Your cart</h1>
        <ServerWakeNotice loading />
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
      </section>
    )
  }

  if (cart.status === 'error') {
    return (
      <section className="space-y-4">
        <title>Cart | playkeys</title>
        <h1 className="text-2xl font-bold">Your cart</h1>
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
        <title>Cart | playkeys</title>
        <h1 className="text-2xl font-bold">Your cart</h1>
        <p className="text-muted">Your cart is empty.</p>
        <Link
          to="/store"
          className="inline-flex h-10 items-center rounded-md bg-accent px-5 text-sm font-bold text-on-accent hover:bg-accent-hover"
        >
          Browse the store
        </Link>
      </section>
    )
  }

  const hasUnavailable = cart.items.some((line) => !line.available)

  return (
    <section className="space-y-6">
      <title>{`Cart (${cart.count}) | playkeys`}</title>
      <h1 className="text-2xl font-bold">Your cart</h1>

      <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
        <ul aria-label="Cart items" className="space-y-3">
          {cart.items.map((line) => (
            <CartLineRow key={line.offer_id} line={line} />
          ))}
        </ul>

        <aside className="space-y-4 self-start rounded-md bg-deep p-6 shadow-card" aria-label="Order summary">
          <h2 className="text-lg font-bold">Summary</h2>
          <dl className="grid grid-cols-[1fr_auto] gap-y-2 text-sm">
            <dt className="text-muted">Keys</dt>
            <dd>{cart.count}</dd>
            <dt className="text-base font-bold">Total</dt>
            <dd className="text-xl font-bold" data-testid="cart-total">
              {formatPrice(cart.total_cents)}
            </dd>
          </dl>
          {hasUnavailable && <p className="text-xs text-muted">Items that can't be bought aren't included in the total.</p>}

          {cart.isGuest ? (
            <>
              <Link
                to={`/login?next=${encodeURIComponent('/checkout')}`}
                className="flex h-10 items-center justify-center rounded-md bg-accent text-sm font-bold text-on-accent hover:bg-accent-hover"
              >
                Log in to check out
              </Link>
              <p className="text-xs text-muted">Your cart is kept when you log in, and prices are updated then.</p>
            </>
          ) : (
            <>
              {hasUnavailable ? (
                <>
                  <Button className="w-full" disabled>
                    Checkout
                  </Button>
                  <p className="text-xs text-muted">Fix the items marked above first.</p>
                </>
              ) : (
                <Link
                  to="/checkout"
                  className="flex h-10 items-center justify-center rounded-md bg-accent text-sm font-bold text-on-accent hover:bg-accent-hover"
                >
                  Checkout
                </Link>
              )}
            </>
          )}
        </aside>
      </div>
    </section>
  )
}

function CartLineRow({ line }: { line: CartLine }) {
  const { setQuantity, remove } = useCart()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const max = Math.min(line.stock, MAX_QUANTITY)
  const name = line.product.name

  async function run(action: () => Promise<void>) {
    setPending(true)
    setError(null)
    try {
      await action()
    } catch (failure) {
      setError(cartErrorMessage(failure))
    } finally {
      setPending(false)
    }
  }

  const productUrl = `/product/${line.product.slug}?platform=${line.platform.slug}&region=${line.region.slug}`

  return (
    <li className="flex gap-4 rounded-md bg-raised p-4">
      <Link to={productUrl} className="w-20 shrink-0 sm:w-28" tabIndex={-1} aria-hidden>
        {line.product.cover_image_url ? (
          <img src={line.product.cover_image_url} alt="" className="aspect-[460/215] w-full rounded-sm object-cover" />
        ) : (
          <div className="aspect-[460/215] w-full rounded-sm bg-surface" />
        )}
      </Link>

      <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1 space-y-1">
          <Link to={productUrl} className="line-clamp-2 font-bold hover:text-accent">
            {name}
          </Link>
          <p className="text-xs text-muted">
            {line.platform.name} · {line.region.name} · Sold by {line.seller.name}
          </p>
          {line.stock === 0 ? (
            <p className="text-xs font-medium text-danger">Sold out</p>
          ) : (
            !line.available && (
              <p className="text-xs font-medium text-accent">Only {line.stock} left. Lower the quantity to buy it.</p>
            )
          )}
          {error && (
            <p role="alert" className="text-xs text-danger">
              {error}
            </p>
          )}
        </div>

        <div className="flex items-center gap-4">
          {line.stock > 0 && (
            <div className="flex items-center rounded-md bg-surface" role="group" aria-label={`Quantity of ${name}`}>
              <StepButton
                label={`One less ${name}`}
                disabled={pending || line.quantity <= 1}
                onClick={() => run(() => setQuantity(line.offer_id, Math.min(line.quantity - 1, max)))}
              >
                −
              </StepButton>
              <output className="w-8 text-center text-sm font-bold" aria-label={`Quantity of ${name}`}>
                {line.quantity}
              </output>
              <StepButton
                label={`One more ${name}`}
                disabled={pending || line.quantity >= max}
                onClick={() => run(() => setQuantity(line.offer_id, line.quantity + 1))}
              >
                +
              </StepButton>
            </div>
          )}
          <p className={cn('w-20 text-right font-bold', !line.available && 'text-muted line-through')}>
            {formatPrice(line.line_total_cents)}
          </p>
          <button
            type="button"
            onClick={() => run(() => remove(line.offer_id))}
            disabled={pending}
            className="text-sm text-muted hover:text-accent disabled:opacity-50"
            aria-label={`Remove ${name}`}
          >
            Remove
          </button>
        </div>
      </div>
    </li>
  )
}

function StepButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string
  disabled: boolean
  onClick: () => void
  children: string
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-9 items-center justify-center rounded-md text-lg hover:text-accent disabled:opacity-40"
    >
      {children}
    </button>
  )
}

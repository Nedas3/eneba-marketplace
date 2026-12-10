import { Link, useLocation, useParams } from 'react-router'
import { Notice } from '../components/Notice'
import { KeyCode } from '../components/orders/KeyCode'
import { OrderStatusBadge } from '../components/orders/OrderStatusBadge'
import { ServerWakeNotice } from '../components/ServerWakeNotice'
import { Skeleton } from '../components/Skeleton'
import { ApiError } from '../lib/api'
import { formatDateTime, formatPrice } from '../lib/format'
import { useOrder } from '../lib/orders'
import type { Order } from '../lib/types'

/** Set by the checkout page when it opens a just-paid order. */
export interface OrderPageState {
  justPaid?: boolean
}

/** Protected (see router): one order, with its keys once paid. */
export function OrderPage() {
  const { id = '' } = useParams()
  const justPaid = (useLocation().state as OrderPageState | null)?.justPaid === true
  const order = useOrder(id)

  if (order.isPending) {
    return (
      <section className="space-y-4">
        <title>Order | playkeys</title>
        <ServerWakeNotice loading />
        <Skeleton className="h-10 w-60" />
        <Skeleton className="h-32" />
      </section>
    )
  }

  if (order.isError) {
    // Someone else's order (403) and a missing one (404) look the same.
    const notFound = order.error instanceof ApiError && [403, 404].includes(order.error.status)
    return (
      <section className="space-y-3">
        <title>Order not found | playkeys</title>
        <h1 className="text-2xl font-bold">{notFound ? 'Order not found' : "Couldn't load this order"}</h1>
        {notFound ? (
          <Link to="/orders" className="-my-3 inline-block py-3 font-medium text-accent hover:underline">
            See your orders
          </Link>
        ) : (
          <Notice tone="error" error={order.error} onRetry={() => order.refetch()}>
            Your order is safe; only this page didn't load.
          </Notice>
        )}
      </section>
    )
  }

  return <OrderView order={order.data} justPaid={justPaid} />
}

function OrderView({ order, justPaid }: { order: Order; justPaid: boolean }) {
  const paid = order.status === 'fulfilled'

  return (
    <section className="space-y-6">
      <title>{`Order #${order.id} | playkeys`}</title>

      {justPaid && paid && (
        <p role="status" className="rounded-md bg-success px-4 py-3 text-sm font-bold text-deep">
          Payment successful. Your keys are ready.
        </p>
      )}

      <header className="space-y-1">
        <h1 className="flex flex-wrap items-center gap-3 text-2xl font-bold">
          Order #{order.id} <OrderStatusBadge status={order.status} />
        </h1>
        <p className="text-sm text-muted">
          Placed {formatDateTime(order.created_at)}
          {order.paid_at && <> · Paid {formatDateTime(order.paid_at)}</>}
        </p>
      </header>

      <StatusNote order={order} />

      <ul aria-label="Order items" className="space-y-3">
        {order.items.map((item) => (
          <li key={item.id} className="space-y-3 rounded-sm border border-line bg-deep p-4">
            <div className="flex flex-wrap items-start gap-x-4 gap-y-1">
              <div className="min-w-0 flex-1">
                {item.product.slug ? (
                  <Link to={`/product/${item.product.slug}`} className="-my-3 inline-block py-3 font-bold hover:text-accent">
                    {item.product.name}
                  </Link>
                ) : (
                  <p className="font-bold">{item.product.name}</p>
                )}
                <p className="text-xs text-muted">
                  {item.platform_name} · {item.region_name} · Sold by {item.seller_name}
                </p>
              </div>
              <p className="text-sm text-muted">
                {item.quantity} × {formatPrice(item.unit_price_cents)}
              </p>
              <p className="w-20 text-right font-bold">{formatPrice(item.line_total_cents)}</p>
            </div>

            {paid && item.keys && item.keys.length > 0 && (
              <ul aria-label={`Keys for ${item.product.name}`} className="space-y-2 border-t border-line pt-3">
                {item.keys.map((key, index) => (
                  <li key={key.id}>
                    <KeyCode
                      code={key.code}
                      label={item.keys!.length === 1 ? `key for ${item.product.name}` : `key ${index + 1} for ${item.product.name}`}
                    />
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>

      <p className="flex justify-end gap-4 text-lg">
        <span className="text-muted">Total</span>
        <span className="font-bold">{formatPrice(order.total_cents)}</span>
      </p>
    </section>
  )
}

function StatusNote({ order }: { order: Order }) {
  const note = (text: string, link: { to: string; label: string }) => (
    <Notice>
      {text}{' '}
      <Link to={link.to} className="-my-3 inline-block py-3 font-medium text-accent hover:underline">
        {link.label}
      </Link>
    </Notice>
  )

  switch (order.status) {
    case 'failed':
      return note('Payment failed. No money was taken. Your items are still in your cart.', { to: '/cart', label: 'Go to cart' })
    case 'expired':
      return note('This order expired before it was paid. Your items are still in your cart.', { to: '/cart', label: 'Go to cart' })
    case 'pending':
      return note(
        `Awaiting payment. The keys are held until ${order.expires_at ? formatDateTime(order.expires_at) : 'shortly'}.`,
        { to: '/checkout', label: 'Go to checkout' },
      )
    case 'fulfilled':
      return null
  }
}

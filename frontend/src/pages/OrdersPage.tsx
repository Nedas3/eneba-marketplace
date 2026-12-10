import { Link, useSearchParams } from 'react-router'
import { OrderStatusBadge } from '../components/orders/OrderStatusBadge'
import { ServerWakeNotice } from '../components/ServerWakeNotice'
import { Skeleton } from '../components/Skeleton'
import { Pagination } from '../components/store/Pagination'
import { formatDateTime, formatPrice } from '../lib/format'
import { useOrders } from '../lib/orders'

/** Protected (see router): the user's order history, 10 per page. */
export function OrdersPage() {
  const [params] = useSearchParams()
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1)
  const orders = useOrders(page)

  return (
    <section className="space-y-6">
      <title>Your orders | playkeys</title>
      <h1 className="text-2xl font-bold">Your orders</h1>

      {orders.isPending ? (
        <div className="space-y-3">
          <ServerWakeNotice loading />
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
      ) : orders.isError ? (
        <p role="alert" className="rounded-md bg-raised px-4 py-3 text-sm">
          Couldn't load your orders.{' '}
          <button type="button" onClick={() => orders.refetch()} className="font-medium text-accent hover:underline">
            Try again
          </button>
        </p>
      ) : orders.data.data.length === 0 ? (
        <div className="space-y-3">
          <p className="text-muted">No orders yet.</p>
          <Link to="/store" className="font-medium text-accent hover:underline">
            Browse the store
          </Link>
        </div>
      ) : (
        <>
          <ul aria-label="Orders" className="space-y-3">
            {orders.data.data.map((order) => (
              <li key={order.id}>
                <Link
                  to={`/orders/${order.id}`}
                  className="flex items-center gap-4 rounded-md bg-raised p-4 hover:bg-surface"
                >
                  {order.cover_image_url ? (
                    <img src={order.cover_image_url} alt="" className="hidden aspect-[460/215] w-28 rounded-sm object-cover sm:block" />
                  ) : (
                    <div className="hidden aspect-[460/215] w-28 rounded-sm bg-surface sm:block" />
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-bold">Order #{order.id}</span>
                      <OrderStatusBadge status={order.status} />
                    </p>
                    <p className="truncate font-medium">
                      {order.product_names.join(', ')}
                      {order.more_products > 0 && <span className="text-muted"> + {order.more_products} more</span>}
                    </p>
                    <p className="text-xs text-muted">
                      {formatDateTime(order.created_at)} · {order.key_count} {order.key_count === 1 ? 'key' : 'keys'}
                    </p>
                  </div>
                  <p className="font-bold">{formatPrice(order.total_cents)}</p>
                </Link>
              </li>
            ))}
          </ul>
          <Pagination
            current={orders.data.meta.current_page}
            last={orders.data.meta.last_page}
            hrefFor={(target) => (target === 1 ? '/orders' : `/orders?page=${target}`)}
          />
        </>
      )}
    </section>
  )
}

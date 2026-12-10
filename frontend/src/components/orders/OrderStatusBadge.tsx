import { cn } from '../../lib/cn'
import type { OrderStatus } from '../../lib/types'

const STATUS: Record<OrderStatus, { label: string; className: string }> = {
  fulfilled: { label: 'Paid', className: 'bg-success text-deep' },
  failed: { label: 'Payment failed', className: 'bg-danger text-white' },
  expired: { label: 'Expired', className: 'bg-white/15 text-text' },
  pending: { label: 'Awaiting payment', className: 'bg-accent text-on-accent' },
}

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const { label, className } = STATUS[status]
  return <span className={cn('rounded-sm px-1.5 py-0.5 text-xs font-bold whitespace-nowrap', className)}>{label}</span>
}

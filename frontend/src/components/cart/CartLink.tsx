import { Link } from 'react-router'
import { useCart } from '../../lib/cartContext'

/** Header cart icon with the number of keys in the cart. */
export function CartLink() {
  const { count, status } = useCart()
  const shown = status === 'ready' ? count : 0

  return (
    <Link
      to="/cart"
      aria-label={shown > 0 ? `Cart, ${shown} ${shown === 1 ? 'item' : 'items'}` : 'Cart'}
      className="relative flex size-10 items-center justify-center rounded-md hover:text-accent"
    >
      <svg viewBox="0 0 24 24" aria-hidden className="size-6 fill-none stroke-current stroke-[1.8]">
        <path d="M3 4h2l2.4 10.2a1 1 0 0 0 1 .8h8.9a1 1 0 0 0 1-.8L20 8H6.2" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="9" cy="19" r="1.5" />
        <circle cx="17" cy="19" r="1.5" />
      </svg>
      {shown > 0 && (
        <span className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-xs font-bold text-on-accent">
          {shown > 99 ? '99+' : shown}
        </span>
      )}
    </Link>
  )
}

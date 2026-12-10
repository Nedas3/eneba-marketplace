import { useCart } from '../../lib/cartContext'

/** After login: guest-cart items that couldn't be moved to the account cart. */
export function CartNotices() {
  const { notices, dismissNotices } = useCart()
  if (notices.length === 0) return null

  return (
    <div role="status" className="mb-6 flex items-start gap-4 rounded-sm border border-line bg-deep px-4 py-3 text-sm">
      <div className="flex-1 space-y-1">
        <p className="font-bold">Some items from your cart couldn't be added</p>
        <ul className="list-disc pl-5 text-muted">
          {notices.map((notice) => (
            <li key={notice}>{notice}</li>
          ))}
        </ul>
      </div>
      <button type="button" onClick={dismissNotices} className="text-muted hover:text-accent" aria-label="Dismiss">
        ✕
      </button>
    </div>
  )
}

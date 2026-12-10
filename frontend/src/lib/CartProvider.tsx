import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { apiRequest } from './api'
import { useAuth } from './authContext'
import { CartContext, summarize, type AddResult, type CartContextValue } from './cartContext'
import {
  emptyGuestCart,
  getGuestCart,
  MAX_GUEST_LINES,
  MAX_QUANTITY,
  setGuestCart,
  subscribeGuestCart,
  type GuestCartLine,
  type OfferSnapshot,
} from './guestCart'
import type { Cart, CartLine, CartMergeResponse, CartSkipReason } from './types'

const toLine = (line: GuestCartLine): CartLine => ({
  ...line,
  line_total_cents: line.price_cents * line.quantity,
  available: line.stock >= line.quantity,
})

const skipMessage = (name: string, reason: CartSkipReason) =>
  reason === 'sold_out' ? `${name} is sold out and was removed from your cart.` : `${name} is no longer sold and was removed from your cart.`

/**
 * One cart for the whole app. Guests use the browser cart (guestCart.ts);
 * logged-in users use the API. When someone logs in with items in the browser
 * cart, they are merged into the account cart and the browser cart is cleared.
 * If the merge fails the browser cart is kept and the merge runs again on the
 * next page load (merging the same items twice gives the same result).
 */
export function CartProvider({ children }: { children: ReactNode }) {
  const { status: authStatus, user } = useAuth()
  const queryClient = useQueryClient()
  const guestItems = useSyncExternalStore(subscribeGuestCart, getGuestCart, emptyGuestCart)
  const [notices, setNotices] = useState<string[]>([])
  const userId = user?.id ?? null
  const isGuest = authStatus === 'guest'

  const server = useQuery<Cart>({
    queryKey: ['cart', userId],
    queryFn: async ({ signal }) => (await apiRequest<{ data: Cart }>('/cart', { signal })).data,
    enabled: authStatus === 'authenticated',
  })

  const setServerCart = useCallback(
    (id: number, cart: Cart) => queryClient.setQueryData<Cart>(['cart', id], cart),
    [queryClient],
  )

  const merge = useMutation({
    mutationFn: ({ items }: { userId: number; items: GuestCartLine[] }) =>
      apiRequest<CartMergeResponse>('/cart/merge', {
        method: 'POST',
        body: { items: items.map(({ offer_id, quantity }) => ({ offer_id, quantity })) },
      }),
    onSuccess: async (response, { userId: id, items }) => {
      // A cart request sent before the merge must not overwrite the merged cart.
      await queryClient.cancelQueries({ queryKey: ['cart', id] })
      setServerCart(id, response.data)
      setGuestCart([])
      const names = new Map(items.map((line) => [line.offer_id, line.product.name]))
      setNotices(response.skipped.map((skip) => skipMessage(names.get(skip.offer_id) ?? 'An item', skip.reason)))
    },
  })

  // Only one merge at a time, even if the effect runs again while it is in flight.
  const merging = useRef(false)
  const { mutate: startMerge } = merge
  useEffect(() => {
    if (authStatus !== 'authenticated' || userId === null || guestItems.length === 0 || merging.current) return
    merging.current = true
    startMerge({ userId, items: guestItems }, { onSettled: () => (merging.current = false) })
  }, [authStatus, userId, guestItems, startMerge])

  const value = useMemo<CartContextValue>(() => {
    const items = isGuest ? guestItems.map(toLine) : (server.data?.items ?? [])
    const status =
      authStatus === 'error' || server.isError
        ? 'error'
        : isGuest || (server.isSuccess && !merge.isPending)
          ? 'ready'
          : 'loading'

    const currentQuantity = (offerId: number) =>
      (isGuest ? getGuestCart() : (queryClient.getQueryData<Cart>(['cart', userId])?.items ?? [])).find(
        (line) => line.offer_id === offerId,
      )?.quantity ?? 0

    async function setQuantity(offerId: number, quantity: number) {
      if (isGuest) {
        setGuestCart(getGuestCart().map((line) => (line.offer_id === offerId ? { ...line, quantity } : line)))
        return
      }
      const response = await apiRequest<{ data: Cart }>(`/cart/items/${offerId}`, { method: 'PUT', body: { quantity } })
      if (userId !== null) setServerCart(userId, response.data)
    }

    return {
      status,
      isGuest,
      ...summarize(items),
      notices,
      dismissNotices: () => setNotices([]),
      setQuantity,

      async add(offer: OfferSnapshot): Promise<AddResult> {
        const current = currentQuantity(offer.offer_id)
        if (current >= Math.min(offer.stock, MAX_QUANTITY)) return 'limit'
        if (!isGuest) {
          await setQuantity(offer.offer_id, current + 1)
          return 'added'
        }
        const lines = getGuestCart()
        if (current === 0 && lines.length >= MAX_GUEST_LINES) return 'full'
        // Refresh the saved copy (price, stock) along with the quantity.
        const line = { ...offer, quantity: current + 1 }
        setGuestCart(current === 0 ? [...lines, line] : lines.map((l) => (l.offer_id === offer.offer_id ? line : l)))
        return 'added'
      },

      async remove(offerId: number) {
        if (isGuest) {
          setGuestCart(getGuestCart().filter((line) => line.offer_id !== offerId))
          return
        }
        await apiRequest(`/cart/items/${offerId}`, { method: 'DELETE' })
        const cart = userId === null ? undefined : queryClient.getQueryData<Cart>(['cart', userId])
        if (cart && userId !== null) {
          setServerCart(userId, summarize(cart.items.filter((line) => line.offer_id !== offerId)))
        }
      },
    }
  }, [
    authStatus,
    isGuest,
    guestItems,
    server.data,
    server.isError,
    server.isSuccess,
    merge.isPending,
    notices,
    queryClient,
    userId,
    setServerCart,
  ])

  return <CartContext value={value}>{children}</CartContext>
}

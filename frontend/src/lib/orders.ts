import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { apiRequest } from './api'
import type { Order, OrderListResponse } from './types'

/** Order history, one page at a time. Cleared from memory on logout (AuthProvider). */
export function useOrders(page: number) {
  return useQuery<OrderListResponse>({
    queryKey: ['orders', page],
    queryFn: ({ signal }) => apiRequest<OrderListResponse>(`/orders?page=${page}`, { signal }),
    placeholderData: keepPreviousData,
  })
}

/** One order; a paid order includes its key codes. */
export function useOrder(id: string) {
  return useQuery<Order>({
    queryKey: ['order', id],
    queryFn: async ({ signal }) => (await apiRequest<{ data: Order }>(`/orders/${id}`, { signal })).data,
    retry: false,
  })
}

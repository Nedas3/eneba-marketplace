import { useQuery } from '@tanstack/react-query'
import { apiGet } from './api'

/** GET /api/homepage item: which block to show, in order, and where its data lives. */
export interface HomepageBlock {
  id: number
  /** 'banners' | 'bestsellers' | 'deals' | 'new-releases'; unknown types are skipped. */
  type: string
  title: string
  /** e.g. "/api/blocks/deals?limit=12" */
  endpoint: string
}

/** GET /api/blocks/banners item */
export interface Banner {
  id: number
  title: string
  subtitle: string | null
  image_url: string
  link_url: string
}

/** The homepage layout: active blocks in the order the database gives. */
export function useHomepageLayout() {
  return useQuery<HomepageBlock[]>({
    queryKey: ['homepage'],
    queryFn: ({ signal }) => apiGet<{ data: HomepageBlock[] }>('/homepage', { signal }).then((r) => r.data),
  })
}

/**
 * One block's items, from the endpoint the layout named. Endpoints are paths on
 * our own API ("/api/blocks/…"); apiGet adds the API host and "/api" itself.
 */
export function useBlockItems<T>(endpoint: string) {
  return useQuery<T[]>(blockQuery<T>(endpoint))
}

/** Shared by useBlockItems and the homepage's "is everything empty?" check: same key, same cache. */
export function blockQuery<T>(endpoint: string) {
  return {
    queryKey: ['block', endpoint],
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      apiGet<{ data: T[] }>(endpoint.replace(/^\/api(?=\/)/, ''), { signal }).then((r) => r.data),
  }
}

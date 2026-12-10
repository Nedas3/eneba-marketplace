const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:8000').replace(/\/$/, '')

/** Laravel error body: { message, errors?: { field: [messages] } } */
interface ErrorBody {
  message?: string
  errors?: Record<string, string[]>
}

export class ApiError extends Error {
  readonly status: number
  readonly body: unknown

  constructor(status: number, body: unknown) {
    super(`API request failed with status ${status}`)
    this.status = status
    this.body = body
  }

  /** The server's own message ("Too many login attempts…"), if it sent one. */
  get serverMessage(): string | null {
    return (this.body as ErrorBody | null)?.message ?? null
  }

  /** First validation message per field, from a 422 response. */
  get fieldErrors(): Record<string, string> {
    const errors = (this.body as ErrorBody | null)?.errors ?? {}
    return Object.fromEntries(Object.entries(errors).map(([field, messages]) => [field, messages[0] ?? '']))
  }
}

/** Login token sent as "Authorization: Bearer …" (set by AuthProvider). */
let authToken: string | null = null
let onUnauthorized: (() => void) | null = null

export function setAuthToken(token: string | null): void {
  authToken = token
}

/** Called when a request sent with a token gets 401 (token expired or revoked). */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  body?: unknown
  signal?: AbortSignal
  /** Extra headers, e.g. Idempotency-Key for checkout. */
  headers?: Record<string, string>
}

/** Call the Laravel API. Throws ApiError on non-2xx responses. */
export async function apiRequest<T>(
  path: string,
  { method = 'GET', body, signal, headers: extraHeaders }: RequestOptions = {},
): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json', ...extraHeaders }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (authToken) headers.Authorization = `Bearer ${authToken}`

  const response = await fetch(`${API_URL}/api${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  })
  const data: unknown = response.status === 204 ? null : await response.json().catch(() => null)

  if (!response.ok) {
    if (response.status === 401 && authToken) onUnauthorized?.()
    throw new ApiError(response.status, data)
  }
  return data as T
}

/**
 * Called once when the app starts. The API (Render) and the database (Neon)
 * both sleep when idle; this request starts waking them while the visitor is
 * still looking at the first page. Errors don't matter here.
 */
export function warmUpApi(): void {
  fetch(`${API_URL}/api/health`, { headers: { Accept: 'application/json' } }).catch(() => {})
}

/** GET shortcut used by the catalog hooks. */
export function apiGet<T>(path: string, init?: { signal?: AbortSignal }): Promise<T> {
  return apiRequest<T>(path, { signal: init?.signal })
}

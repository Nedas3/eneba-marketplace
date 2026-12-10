import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, apiRequest, setAuthToken, setUnauthorizedHandler, warmUpApi } from './api'

const fetchMock = vi.fn()

function respond(status: number, body: unknown) {
  fetchMock.mockResolvedValueOnce(new Response(body === null ? null : JSON.stringify(body), { status }))
}

describe('apiRequest', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockReset()
  })
  afterEach(() => {
    setAuthToken(null)
    setUnauthorizedHandler(null)
    vi.unstubAllGlobals()
  })

  it('sends the login token and a JSON body', async () => {
    setAuthToken('secret-token')
    respond(200, { ok: true })

    await apiRequest('/auth/login', { method: 'POST', body: { email: 'a@b.c' } })

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toMatch(/\/api\/auth\/login$/)
    expect(init.method).toBe('POST')
    expect(init.headers).toMatchObject({ Authorization: 'Bearer secret-token', 'Content-Type': 'application/json' })
    expect(JSON.parse(init.body)).toEqual({ email: 'a@b.c' })
  })

  it('sends no Authorization header without a token', async () => {
    respond(200, {})
    await apiRequest('/products')
    expect(fetchMock.mock.calls[0][1].headers).not.toHaveProperty('Authorization')
  })

  it('turns Laravel validation errors into one message per field', async () => {
    respond(422, { message: 'Invalid.', errors: { email: ['Taken.', 'Other.'], password: ['Too short.'] } })

    const error = await apiRequest('/auth/register', { method: 'POST', body: {} }).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).fieldErrors).toEqual({ email: 'Taken.', password: 'Too short.' })
  })

  it('reports an expired token', async () => {
    const onUnauthorized = vi.fn()
    setUnauthorizedHandler(onUnauthorized)
    setAuthToken('expired')
    respond(401, { message: 'Unauthenticated.' })

    await expect(apiRequest('/auth/me')).rejects.toBeInstanceOf(ApiError)
    expect(onUnauthorized).toHaveBeenCalledOnce()
  })

  it('handles empty 204 responses', async () => {
    respond(204, null)
    await expect(apiRequest('/auth/logout', { method: 'POST' })).resolves.toBeNull()
  })

  it('sends extra headers such as Idempotency-Key', async () => {
    respond(201, { ok: true })

    await apiRequest('/checkout', { method: 'POST', body: {}, headers: { 'Idempotency-Key': 'attempt-1234' } })

    expect(fetchMock.mock.calls[0][1].headers).toMatchObject({ 'Idempotency-Key': 'attempt-1234', Accept: 'application/json' })
  })

  it('wakes the API once at start-up and ignores failures', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))

    expect(() => warmUpApi()).not.toThrow()
    await Promise.resolve()

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/health$/)
  })
})

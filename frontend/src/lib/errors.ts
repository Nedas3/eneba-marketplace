import { ApiError } from './api'

/** Turn a failed request into messages per field (422) and/or one for the whole form. */
export function describeError(error: unknown): { fields: Record<string, string>; form: string | null } {
  if (error instanceof ApiError && error.status === 422) return { fields: error.fieldErrors, form: null }
  if (error instanceof ApiError && error.status === 429) {
    return { fields: {}, form: error.serverMessage ?? 'Too many attempts. Please wait a minute.' }
  }
  return { fields: {}, form: failureReason(error) }
}

export const OFFLINE_MESSAGE = "Can't reach the server. Check your connection and try again."
export const SERVER_PROBLEM_MESSAGE = 'Something went wrong on our side. Please try again in a moment.'

/**
 * Why a request failed, in words: no answer at all (offline, server asleep or
 * down) or a server error. Other statuses (404, 403…) are for the page to explain.
 */
export function failureReason(error: unknown): string {
  if (!(error instanceof ApiError)) return OFFLINE_MESSAGE
  if (error.status >= 500) return SERVER_PROBLEM_MESSAGE
  return 'Something went wrong. Please try again.'
}

/**
 * Whether a failed query is worth asking again. A lost connection or a server
 * error (502/503 while Render wakes up) can pass; an answer such as 404 or 422
 * won't change, so the page explains it at once instead of after ~7 s of retries.
 */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && error.status < 500) return false
  return failureCount < 3
}

/** The messages browsers use when a dynamically imported file can't be loaded. */
export function isChunkLoadError(error: Error): boolean {
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(
    error.message,
  )
}

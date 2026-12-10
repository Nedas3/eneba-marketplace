import { ApiError } from './api'

/** Turn a failed request into messages per field (422) and/or one for the whole form. */
export function describeError(error: unknown): { fields: Record<string, string>; form: string | null } {
  if (error instanceof ApiError && error.status === 422) return { fields: error.fieldErrors, form: null }
  if (error instanceof ApiError && error.status === 429) {
    return { fields: {}, form: error.serverMessage ?? 'Too many attempts. Please wait a minute.' }
  }
  return { fields: {}, form: 'Could not reach the server. Please try again.' }
}

/** The messages browsers use when a dynamically imported file can't be loaded. */
export function isChunkLoadError(error: Error): boolean {
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(
    error.message,
  )
}

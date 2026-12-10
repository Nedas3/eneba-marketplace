import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '../lib/api'
import { failureReason, OFFLINE_MESSAGE, SERVER_PROBLEM_MESSAGE, shouldRetry } from '../lib/errors'
import { Notice } from './Notice'

describe('failureReason', () => {
  it('tells a lost connection from a server problem', () => {
    expect(failureReason(new TypeError('Failed to fetch'))).toBe(OFFLINE_MESSAGE)
    expect(failureReason(new ApiError(503, null))).toBe(SERVER_PROBLEM_MESSAGE)
    expect(failureReason(new ApiError(500, null))).toBe(SERVER_PROBLEM_MESSAGE)
    expect(failureReason(new ApiError(418, null))).toBe('Something went wrong. Please try again.')
  })
})

describe('shouldRetry', () => {
  it('retries only what a retry can fix, at most three times', () => {
    expect(shouldRetry(0, new TypeError('Failed to fetch'))).toBe(true)
    expect(shouldRetry(2, new ApiError(503, null))).toBe(true)
    expect(shouldRetry(3, new ApiError(503, null))).toBe(false)
    for (const status of [401, 403, 404, 422, 429]) expect(shouldRetry(0, new ApiError(status, null))).toBe(false)
  })
})

describe('Notice', () => {
  it('is a polite status for information', () => {
    render(<Notice>No products match these filters.</Notice>)

    expect(screen.getByRole('status')).toHaveTextContent('No products match these filters.')
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('is an alert for errors, says why, and retries', async () => {
    const retry = vi.fn()
    render(
      <Notice tone="error" error={new TypeError('Failed to fetch')} onRetry={retry}>
        Couldn't load products.
      </Notice>,
    )

    expect(screen.getByRole('alert')).toHaveTextContent(`Couldn't load products. ${OFFLINE_MESSAGE}`)
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(retry).toHaveBeenCalledOnce()
  })
})

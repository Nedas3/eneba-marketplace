import { useEffect, useState } from 'react'

/**
 * The API runs on Render's free tier, which sleeps after ~15 min idle and
 * takes 30–60 s to wake. Show a hint if loading takes longer than usual.
 */
export function ServerWakeNotice({ loading }: { loading: boolean }) {
  const [slow, setSlow] = useState(false)

  useEffect(() => {
    if (!loading) return
    const timer = setTimeout(() => setSlow(true), 3000)
    return () => {
      clearTimeout(timer)
      setSlow(false)
    }
  }, [loading])

  if (!loading) return null
  // Placeholders are hidden from screen readers, so say "Loading…" right away.
  if (!slow) {
    return (
      <p role="status" className="sr-only">
        Loading…
      </p>
    )
  }

  return (
    <p role="status" className="rounded-md bg-surface px-4 py-3 text-sm text-muted">
      Waking up the server — the free hosting tier sleeps when idle, this can take up to a minute…
    </p>
  )
}

import { useEffect, useState } from 'react'

type CopyState = 'idle' | 'copied' | 'failed'

/** A bought key: hidden until "Reveal key", then shown with a Copy button. */
export function KeyCode({ code, label }: { code: string; label: string }) {
  const [revealed, setRevealed] = useState(false)
  const [copy, setCopy] = useState<CopyState>('idle')

  // "Copied ✓" / "Couldn't copy" go back to "Copy" after a moment.
  useEffect(() => {
    if (copy === 'idle') return
    const timer = setTimeout(() => setCopy('idle'), 2500)
    return () => clearTimeout(timer)
  }, [copy])

  async function copyCode() {
    try {
      // Missing on pages that aren't served over HTTPS, and browsers may refuse it.
      if (!navigator.clipboard) throw new Error('Clipboard not available')
      await navigator.clipboard.writeText(code)
      setCopy('copied')
    } catch {
      setCopy('failed')
    }
  }

  if (!revealed) {
    return (
      <div className="flex items-center gap-3">
        <code className="font-mono tracking-wider text-muted" aria-label={`${label}, hidden`}>
          •••••-•••••-•••••
        </code>
        <button
          type="button"
          onClick={() => setRevealed(true)}
          className="h-11 rounded-md px-2 text-sm font-medium text-accent hover:underline"
          aria-label={`Reveal ${label}`}
        >
          Reveal key
        </button>
      </div>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <code className="rounded-sm bg-surface px-2 py-1 font-mono tracking-wider select-all" aria-label={label}>
        {code}
      </code>
      <button
        type="button"
        onClick={copyCode}
        className="h-11 rounded-md px-2 text-sm font-medium text-accent hover:underline"
        aria-label={copy === 'idle' ? `Copy ${label}` : undefined}
      >
        {copy === 'copied' ? 'Copied ✓' : copy === 'failed' ? "Couldn't copy" : 'Copy'}
      </button>
      <span role="status" className="sr-only">
        {copy === 'copied' ? 'Key copied' : copy === 'failed' ? "Couldn't copy the key. Select it and copy it by hand." : ''}
      </span>
    </div>
  )
}

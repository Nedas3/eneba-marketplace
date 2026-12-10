import { useState } from 'react'

const COLLAPSED_LENGTH = 600

/** Long Steam descriptions start collapsed with "Show more". */
export function Description({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false)
  const long = text.length > COLLAPSED_LENGTH

  return (
    <div className="space-y-2">
      <p className={`text-sm leading-6 whitespace-pre-line text-muted ${long && !expanded ? 'line-clamp-6' : ''}`}>
        {text}
      </p>
      {long && (
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          className="inline-flex h-11 items-center text-sm font-medium text-accent hover:underline"
        >
          {expanded ? 'Show less' : 'Show more'}
        </button>
      )}
    </div>
  )
}

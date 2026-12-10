import { useState } from 'react'
import { cn } from '../../lib/cn'

/** Cover plus Steam screenshots: one large image and clickable thumbnails. */
export function Gallery({ name, cover, screenshots }: { name: string; cover: string | null; screenshots: string[] }) {
  const images = [cover, ...screenshots].filter((url): url is string => Boolean(url))
  const [index, setIndex] = useState(0)

  if (images.length === 0) return <div className="aspect-video rounded-md bg-deep" />

  return (
    <div className="space-y-3">
      {/* contain, not cover: the wide Steam cover would lose its edges in a 16:9 frame */}
      <img
        src={images[index]}
        alt={index === 0 ? `${name} cover` : `${name} screenshot ${index}`}
        fetchPriority="high"
        className="aspect-video w-full rounded-md bg-deep object-contain"
      />
      {images.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {images.map((url, i) => (
            <button
              key={url}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={i === 0 ? 'Show cover' : `Show screenshot ${i}`}
              aria-pressed={i === index}
              className={cn(
                'aspect-video w-24 shrink-0 overflow-hidden rounded-sm bg-deep',
                i === index ? 'ring-2 ring-accent' : 'opacity-70 hover:opacity-100',
              )}
            >
              <img src={url} alt="" loading="lazy" className="size-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

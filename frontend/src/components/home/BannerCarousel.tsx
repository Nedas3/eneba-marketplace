import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { cn } from '../../lib/cn'
import { useBlockItems, type Banner, type HomepageBlock } from '../../lib/homepage'
import { Skeleton } from '../Skeleton'
import { BlockError } from './BlockError'

const SLIDE_INTERVAL_MS = 6000

export function BannerCarousel({ block }: { block: HomepageBlock }) {
  const banners = useBlockItems<Banner>(block.endpoint)

  if (banners.isPending) return <Skeleton className="h-64 rounded-md sm:h-80 lg:h-96" />
  if (banners.isError) return <BlockError title={block.title} error={banners.error} onRetry={() => banners.refetch()} />
  if (banners.data.length === 0) return null

  return <Carousel title={block.title} banners={banners.data} />
}

/**
 * Slides change every 6 s, pausing while hovered or focused, and not at all when
 * the visitor prefers reduced motion. Arrows and dots for manual control.
 */
function Carousel({ title, banners }: { title: string; banners: Banner[] }) {
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const count = banners.length

  useEffect(() => {
    if (paused || count < 2 || prefersReducedMotion()) return
    const timer = setInterval(() => setIndex((i) => (i + 1) % count), SLIDE_INTERVAL_MS)
    return () => clearInterval(timer)
  }, [paused, count])

  const go = (next: number) => setIndex((next + count) % count)

  return (
    <section
      aria-roledescription="carousel"
      aria-label={title}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="relative h-64 overflow-hidden rounded-md bg-deep shadow-card sm:h-80 lg:h-96"
    >
      <h2 className="sr-only">{title}</h2>

      {banners.map((banner, i) => (
        <div
          key={banner.id}
          role="group"
          aria-roledescription="slide"
          aria-label={`${i + 1} of ${count}`}
          aria-hidden={i !== index}
          inert={i !== index}
          className={cn('absolute inset-0 transition-opacity duration-700', i === index ? 'opacity-100' : 'opacity-0')}
        >
          {/* The first slide is usually the largest thing on screen: fetch it first. */}
          <img
            src={banner.image_url}
            alt=""
            fetchPriority={i === 0 ? 'high' : 'low'}
            className="size-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-deep via-deep/60 to-transparent" />
          {/* From sm up the ‹ arrow is visible (12–52 px from the left), so the text starts at 64 px. */}
          <div className="absolute inset-y-0 left-0 flex max-w-xl flex-col justify-center gap-3 p-6 sm:py-10 sm:pr-10 sm:pl-16">
            <h3 className="text-2xl font-bold sm:text-4xl">{banner.title}</h3>
            {banner.subtitle && <p className="line-clamp-2 text-sm text-muted sm:text-base">{banner.subtitle}</p>}
            <Link
              to={banner.link_url}
              className="mt-2 inline-flex h-11 w-fit items-center rounded-md bg-accent px-5 text-sm font-bold text-on-accent hover:bg-accent-hover"
            >
              View offers
            </Link>
          </div>
        </div>
      ))}

      {count > 1 && (
        <>
          <ArrowButton side="left" label="Previous slide" onClick={() => go(index - 1)} />
          <ArrowButton side="right" label="Next slide" onClick={() => go(index + 1)} />
          <div className="absolute bottom-1 left-1/2 flex -translate-x-1/2">
            {banners.map((banner, i) => (
              <button
                key={banner.id}
                type="button"
                aria-label={`Go to slide ${i + 1}`}
                aria-current={i === index}
                onClick={() => go(i)}
                className="group flex h-11 min-w-8 items-center justify-center px-1"
              >
                <span
                  aria-hidden
                  className={cn(
                    'h-2 rounded-full transition-all',
                    i === index ? 'w-6 bg-accent' : 'w-2 bg-white/40 group-hover:bg-white/70',
                  )}
                />
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  )
}

function ArrowButton({ side, label, onClick }: { side: 'left' | 'right'; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={cn(
        'absolute top-1/2 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full bg-deep/70 text-xl hover:bg-surface sm:flex',
        side === 'left' ? 'left-3' : 'right-3',
      )}
    >
      {side === 'left' ? '‹' : '›'}
    </button>
  )
}

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

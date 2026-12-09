import { usePlatformName } from '../lib/catalog'

/** Platform name (from /api/filters) for a slug such as "xbox". */
export function PlatformBadge({ slug }: { slug: string }) {
  const name = usePlatformName(slug)

  return (
    <span className="rounded-sm bg-white/10 px-1.5 py-0.5 text-xs leading-none text-muted">{name}</span>
  )
}

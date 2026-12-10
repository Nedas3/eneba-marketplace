import { ServerWakeNotice } from '../components/ServerWakeNotice'
import { ProductCardSkeleton, Skeleton } from '../components/Skeleton'
import { BannerCarousel } from '../components/home/BannerCarousel'
import { ProductRow } from '../components/home/ProductRow'
import { useQueries } from '@tanstack/react-query'
import { Link } from 'react-router'
import { Notice } from '../components/Notice'
import { blockQuery, useHomepageLayout, type HomepageBlock } from '../lib/homepage'

/** Where each product block's "See all" link goes. */
const SEE_ALL: Record<string, string> = {
  bestsellers: '/store?sort=popular',
  deals: '/store',
  'new-releases': '/store?sort=newest',
}

/**
 * The homepage renders whatever blocks /api/homepage lists, in that order; each
 * block loads its own endpoint. Nothing about the blocks is hardcoded here.
 */
export function HomePage() {
  const layout = useHomepageLayout()
  // Same queries (same keys) as the blocks themselves: no extra requests.
  const known = (layout.data ?? []).filter(isKnown)
  const items = useQueries({ queries: known.map((block) => blockQuery<unknown>(block.endpoint)) })
  const nothingToShow =
    layout.isSuccess && items.every((query) => query.isSuccess && query.data.length === 0)

  return (
    <div className="space-y-12">
      <h1 className="sr-only">playkeys: game keys from trusted sellers</h1>

      {layout.isPending && (
        <>
          <ServerWakeNotice loading />
          <Skeleton className="h-64 rounded-md sm:h-80 lg:h-96" />
          <div className="flex gap-4 overflow-hidden">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="w-56 shrink-0">
                <ProductCardSkeleton />
              </div>
            ))}
          </div>
        </>
      )}

      {layout.isError && (
        <Notice tone="error" error={layout.error} onRetry={() => layout.refetch()}>
          Couldn't load the homepage.
        </Notice>
      )}

      {nothingToShow && (
        <Notice>
          There's nothing on the homepage right now.{' '}
          <Link to="/store" className="-my-3 inline-block py-3 font-medium text-accent hover:underline">
            Browse all products
          </Link>
        </Notice>
      )}

      {layout.data?.map((block) => <Block key={block.id} block={block} />)}
    </div>
  )
}

function isKnown(block: HomepageBlock): boolean {
  return block.type === 'banners' || block.type in SEE_ALL
}

function Block({ block }: { block: HomepageBlock }) {
  if (block.type === 'banners') return <BannerCarousel block={block} />
  const seeAll = SEE_ALL[block.type]
  if (seeAll) return <ProductRow block={block} seeAllHref={seeAll} />
  return null // a block type this frontend doesn't know yet
}

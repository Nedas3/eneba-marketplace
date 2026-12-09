import { ServerWakeNotice } from '../components/ServerWakeNotice'
import { ProductCardSkeleton, Skeleton } from '../components/Skeleton'
import { BannerCarousel } from '../components/home/BannerCarousel'
import { ProductRow } from '../components/home/ProductRow'
import { useHomepageLayout, type HomepageBlock } from '../lib/homepage'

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
        <p role="alert" className="rounded-md bg-raised px-4 py-3 text-sm">
          Couldn't load the homepage.{' '}
          <button type="button" onClick={() => layout.refetch()} className="font-medium text-accent hover:underline">
            Try again
          </button>
        </p>
      )}

      {layout.data?.map((block) => <Block key={block.id} block={block} />)}
    </div>
  )
}

function Block({ block }: { block: HomepageBlock }) {
  if (block.type === 'banners') return <BannerCarousel block={block} />
  const seeAll = SEE_ALL[block.type]
  if (seeAll) return <ProductRow block={block} seeAllHref={seeAll} />
  return null // a block type this frontend doesn't know yet
}

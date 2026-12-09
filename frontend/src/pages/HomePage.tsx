import { ProductCard } from '../components/ProductCard'
import { ServerWakeNotice } from '../components/ServerWakeNotice'
import { ProductCardSkeleton } from '../components/Skeleton'
import { useProducts } from '../lib/catalog'

/** Preview of the product cards until the homepage blocks arrive in Phase 4. */
export function HomePage() {
  const products = useProducts('sort=popular')

  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-bold">Popular right now</h1>
      <ServerWakeNotice loading={products.isPending} />

      {products.isError && <p className="text-danger">Could not load products. Please try again.</p>}

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {products.isPending && Array.from({ length: 8 }, (_, i) => <ProductCardSkeleton key={i} />)}
        {products.data?.data.slice(0, 12).map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>
    </section>
  )
}

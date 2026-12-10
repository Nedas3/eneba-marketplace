import { getList, type ListParam } from '../../lib/storeParams'
import type { FilterOptions, ProductListResponse } from '../../lib/types'
import { CheckboxFilter, type FilterChoice } from './CheckboxFilter'
import { PriceFilter } from './PriceFilter'

/** All filter groups. Options come from /api/filters, counts from the listing's facets. */
export function FilterSidebar({
  params,
  options,
  facets,
  onToggle,
  onPrice,
}: {
  params: URLSearchParams
  options: FilterOptions | undefined
  facets: ProductListResponse['facets'] | undefined
  onToggle: (key: ListParam, value: string) => void
  onPrice: (min: string, max: string) => void
}) {
  const priceMin = params.get('price_min') ?? ''
  const priceMax = params.get('price_max') ?? ''
  const toChoices = (list: { slug: string; name: string }[] = []): FilterChoice[] =>
    list.map((item) => ({ value: item.slug, label: item.name }))

  const groups: { key: ListParam; title: string; choices: FilterChoice[]; visibleCount?: number; placeholderRows?: number }[] = [
    { key: 'platform', title: 'Platforms', choices: toChoices(options?.platforms), placeholderRows: 5 },
    {
      key: 'type',
      title: 'Product type',
      choices: (options?.types ?? []).map((type) => ({ value: type.value, label: type.label })),
      placeholderRows: 4,
    },
    { key: 'genre', title: 'Genres', choices: toChoices(options?.genres), visibleCount: 8, placeholderRows: 9 },
    { key: 'region', title: 'Regions', choices: toChoices(options?.regions), placeholderRows: 3 },
  ]

  return (
    <div className="space-y-3">
      <PriceFilter
        key={`${priceMin}-${priceMax}`}
        min={priceMin}
        max={priceMax}
        placeholderMin={options?.price.min_cents == null ? undefined : Math.floor(options.price.min_cents / 100)}
        placeholderMax={options?.price.max_cents == null ? undefined : Math.ceil(options.price.max_cents / 100)}
        onApply={onPrice}
      />
      {groups.map((group) => (
        <CheckboxFilter
          key={group.key}
          title={group.title}
          options={group.choices}
          selected={getList(params, group.key)}
          counts={facets?.[group.key]}
          onToggle={(value) => onToggle(group.key, value)}
          visibleCount={group.visibleCount}
          placeholderRows={group.placeholderRows}
        />
      ))}
    </div>
  )
}

<?php

namespace App\Catalog;

use App\Models\Offer;
use App\Models\Platform;
use App\Models\Product;
use App\Models\ProductKey;
use App\Models\Region;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Query\Builder as QueryBuilder;
use Illuminate\Support\Facades\DB;

/**
 * Builds the store listing query. Each product row gets:
 *  - lowest_price_cents: cheapest offer that still has an available key and
 *    matches the platform/region filters (null = out of stock for this filter)
 *  - platform_slugs: JSON array of platforms the product is sold on
 *
 * Search matches a name when it contains the term (partial names) or when the
 * term is similar enough to a word sequence in it (typos), using pg_trgm.
 */
final class ProductQuery
{
    /**
     * Minimum pg_trgm word_similarity for a typo match. Tuned on the catalog:
     * intended matches with typos score >= 0.60 ("elden rnig" → ELDEN RING),
     * unrelated names <= 0.50 ("stardew" → Starfield).
     */
    public const WORD_SIMILARITY_THRESHOLD = 0.55;

    /** Minimum similarity for a "Did you mean …?" suggestion when nothing matches. */
    public const SUGGESTION_THRESHOLD = 0.3;

    /** @return Builder<Product> */
    public static function build(ProductFilters $filters): Builder
    {
        $query = Product::query()
            ->select('products.*', 'prices.lowest_price_cents')
            ->selectSub(self::platformSlugs(), 'platform_slugs')
            ->leftJoinSub(self::lowestPrices($filters), 'prices', 'prices.product_id', '=', 'products.id');

        if ($filters->hasSearch()) {
            self::applySearch($query, $filters->search);
        }

        if ($filters->types !== []) {
            $query->whereIn('products.type', $filters->types);
        }

        if ($filters->genres !== []) {
            $query->whereHas('genres', fn (Builder $genres) => $genres->whereIn('genres.slug', $filters->genres));
        }

        // A platform/region filter lists only products sold there (in stock or not).
        if ($filters->hasOfferFilters()) {
            $query->whereExists(function (QueryBuilder $offers) use ($filters) {
                $offers->selectRaw('1')->from('offers')->whereColumn('offers.product_id', 'products.id');
                self::applyOfferFilters($offers, $filters);
            });
        }

        // Price filters only make sense for products that have a price (are in stock).
        if ($filters->priceMinCents !== null) {
            $query->where('prices.lowest_price_cents', '>=', $filters->priceMinCents);
        }
        if ($filters->priceMaxCents !== null) {
            $query->where('prices.lowest_price_cents', '<=', $filters->priceMaxCents);
        }

        return self::applySort($query, $filters);
    }

    /**
     * Closest product name to a search term that matched nothing, for
     * "Did you mean …?". Null when nothing is reasonably close.
     */
    public static function closestName(string $search): ?string
    {
        return Product::query()
            ->whereRaw('word_similarity(?, name) >= ?', [$search, self::SUGGESTION_THRESHOLD])
            ->orderByRaw('word_similarity(?, name) desc', [$search])
            ->orderByRaw('similarity(?, name) desc', [$search])
            ->value('name');
    }

    /** @param  Builder<Product>  $query */
    private static function applySearch(Builder $query, string $search): void
    {
        // The <% operator compares against this session setting; it can use the
        // trigram GIN index on products.name, unlike calling word_similarity().
        DB::select("select set_config('pg_trgm.word_similarity_threshold', ?, false)", [(string) self::WORD_SIMILARITY_THRESHOLD]);

        $query->where(fn (Builder $match) => $match
            ->where('products.name', 'ilike', '%'.self::escapeLike($search).'%')
            ->orWhereRaw('? <% products.name', [$search]));
    }

    /** Treat % and _ typed by the user as text, not LIKE wildcards. */
    private static function escapeLike(string $value): string
    {
        return addcslashes($value, '\\%_');
    }

    /** Cheapest purchasable offer per product, respecting platform/region filters. */
    private static function lowestPrices(ProductFilters $filters): QueryBuilder
    {
        $prices = Offer::query()->toBase()
            ->select('offers.product_id', DB::raw('min(offers.price_cents) as lowest_price_cents'))
            ->whereExists(
                // Reuses ProductKey::available(), the single definition of "can be sold now".
                ProductKey::query()->available()->whereColumn('product_keys.offer_id', 'offers.id')->select(DB::raw('1'))->toBase()
            )
            ->groupBy('offers.product_id');

        self::applyOfferFilters($prices, $filters);

        return $prices;
    }

    private static function applyOfferFilters(QueryBuilder $offers, ProductFilters $filters): void
    {
        if ($filters->platforms !== []) {
            $offers->whereIn('offers.platform_id', Platform::query()->select('id')->whereIn('slug', $filters->platforms)->toBase());
        }
        if ($filters->regions !== []) {
            $offers->whereIn('offers.region_id', Region::query()->select('id')->whereIn('slug', $filters->regions)->toBase());
        }
    }

    /** JSON array of the product's platform slugs, e.g. ["playstation","steam"]. */
    private static function platformSlugs(): QueryBuilder
    {
        return DB::table('offers')
            ->join('platforms', 'platforms.id', '=', 'offers.platform_id')
            ->whereColumn('offers.product_id', 'products.id')
            ->selectRaw('coalesce(json_agg(distinct platforms.slug order by platforms.slug), \'[]\'::json)');
    }

    /**
     * @param  Builder<Product>  $query
     * @return Builder<Product>
     */
    private static function applySort(Builder $query, ProductFilters $filters): Builder
    {
        $sort = $filters->sort === ProductSort::Relevance && ! $filters->hasSearch()
            ? ProductSort::Popular
            : $filters->sort;

        match ($sort) {
            ProductSort::Popular => $query->orderByDesc('products.sales_count'),
            ProductSort::PriceAsc => $query->orderByRaw('prices.lowest_price_cents asc nulls last'),
            ProductSort::PriceDesc => $query->orderByRaw('prices.lowest_price_cents desc nulls last'),
            ProductSort::Newest => $query->orderByRaw('products.release_date desc nulls last'),
            ProductSort::Name => $query->orderByRaw('lower(products.name) asc'),
            ProductSort::Relevance => self::orderByRelevance($query, (string) $filters->search),
        };

        // Tie-breaker: equal values keep a stable order across pages.
        return $query->orderBy('products.id');
    }

    /**
     * Exact name, then names starting with the term, then containing it, then
     * by trigram similarity (word, then whole name), then popularity.
     *
     * @param  Builder<Product>  $query
     */
    private static function orderByRelevance(Builder $query, string $search): void
    {
        $escaped = self::escapeLike($search);

        $query
            ->orderByRaw(
                'case when lower(products.name) = lower(?) then 0
                      when products.name ilike ? then 1
                      when products.name ilike ? then 2
                      else 3 end',
                [$search, $escaped.'%', '%'.$escaped.'%'],
            )
            ->orderByRaw('word_similarity(?, products.name) desc', [$search])
            ->orderByRaw('similarity(?, products.name) desc', [$search])
            ->orderByDesc('products.sales_count');
    }
}

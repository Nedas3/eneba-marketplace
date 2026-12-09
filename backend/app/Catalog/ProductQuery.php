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
 */
final class ProductQuery
{
    /** @return Builder<Product> */
    public static function build(ProductFilters $filters): Builder
    {
        $query = Product::query()
            ->select('products.*', 'prices.lowest_price_cents')
            ->selectSub(self::platformSlugs(), 'platform_slugs')
            ->leftJoinSub(self::lowestPrices($filters), 'prices', 'prices.product_id', '=', 'products.id');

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

        return self::applySort($query, $filters->sort);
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
    private static function applySort(Builder $query, ProductSort $sort): Builder
    {
        match ($sort) {
            ProductSort::Popular => $query->orderByDesc('products.sales_count'),
            ProductSort::PriceAsc => $query->orderByRaw('prices.lowest_price_cents asc nulls last'),
            ProductSort::PriceDesc => $query->orderByRaw('prices.lowest_price_cents desc nulls last'),
            ProductSort::Newest => $query->orderByRaw('products.release_date desc nulls last'),
            ProductSort::Name => $query->orderByRaw('lower(products.name) asc'),
        };

        // Tie-breaker: equal values keep a stable order across pages.
        return $query->orderBy('products.id');
    }
}

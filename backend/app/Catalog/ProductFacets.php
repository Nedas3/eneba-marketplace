<?php

namespace App\Catalog;

use App\Models\Product;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Result counts per filter option ("Xbox (57)").
 *
 * Options within a group are OR-ed and groups are AND-ed, so each group's counts
 * apply all other filters (and search, price) but ignore the group's own
 * selection: with Xbox ticked, Steam still shows how many results ticking it
 * would add. One query per group, each reusing ProductQuery.
 */
final class ProductFacets
{
    /**
     * @return array{platform: object, region: object, genre: object, type: object}
     *                                                                              slug → count, options with no results left out
     */
    public static function for(ProductFilters $filters): array
    {
        return [
            'platform' => self::offerCounts($filters->without('platform'), 'platforms', 'platform_id'),
            'region' => self::offerCounts($filters->without('region'), 'regions', 'region_id'),
            'genre' => self::genreCounts($filters->without('genre')),
            'type' => self::typeCounts($filters->without('type')),
        ];
    }

    /** Ids of the products matching these filters, as a subquery. */
    private static function matchingIds(ProductFilters $filters): Builder
    {
        return ProductQuery::build($filters)->reorder()->select('products.id');
    }

    /** Products sold on each platform (or region), among offers matching the other offer filter. */
    private static function offerCounts(ProductFilters $filters, string $table, string $column): object
    {
        $query = DB::table('offers')
            ->join($table, "{$table}.id", '=', "offers.{$column}")
            ->whereIn('offers.product_id', self::matchingIds($filters))
            ->groupBy("{$table}.slug")
            ->select("{$table}.slug", DB::raw('count(distinct offers.product_id) as total'));

        ProductQuery::applyOfferFilters($query, $filters);

        return self::counts($query->pluck('total', 'slug')->all());
    }

    private static function genreCounts(ProductFilters $filters): object
    {
        return self::counts(DB::table('genre_product')
            ->join('genres', 'genres.id', '=', 'genre_product.genre_id')
            ->whereIn('genre_product.product_id', self::matchingIds($filters))
            ->groupBy('genres.slug')
            ->select('genres.slug', DB::raw('count(*) as total'))
            ->pluck('total', 'slug')
            ->all());
    }

    private static function typeCounts(ProductFilters $filters): object
    {
        return self::counts(Product::query()
            ->whereIn('id', self::matchingIds($filters))
            ->groupBy('type')
            ->select('type', DB::raw('count(*) as total'))
            ->toBase()      // plain rows: type stays a string, not the ProductType cast
            ->pluck('total', 'type')
            ->all());
    }

    /**
     * Sorted by slug for a stable response; an object so an empty group encodes
     * as {} in JSON, not [].
     *
     * @param  array<string, int|string>  $counts
     */
    private static function counts(array $counts): object
    {
        ksort($counts);

        return (object) array_map('intval', $counts);
    }
}

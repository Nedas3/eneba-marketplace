<?php

namespace App\Http\Controllers\Api;

use App\Catalog\ProductFilters;
use App\Catalog\ProductQuery;
use App\Catalog\ProductSort;
use App\Enums\ProductType;
use App\Http\Controllers\Controller;
use App\Http\Requests\BlockLimitRequest;
use App\Http\Resources\BannerResource;
use App\Http\Resources\ProductListResource;
use App\Models\Banner;
use App\Models\Product;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * One endpoint per homepage block type. Product blocks list in-stock products
 * in the store's card shape (same ProductQuery, so prices match everywhere).
 */
class BlockController extends Controller
{
    public const DEFAULT_LIMIT = 12;

    public const MAX_LIMIT = 24;

    /** Active banners in position order. */
    public function banners(): AnonymousResourceCollection
    {
        return BannerResource::collection(
            Banner::query()->where('is_active', true)->orderBy('position')->orderBy('id')->get(),
        );
    }

    /** Most sold first. */
    public function bestsellers(BlockLimitRequest $request): AnonymousResourceCollection
    {
        return $this->products(
            self::inStock(ProductQuery::build(new ProductFilters(sort: ProductSort::Popular))),
            $request->limit(),
        );
    }

    /** Biggest saving of the cheapest offer against the retail price first. */
    public function deals(BlockLimitRequest $request): AnonymousResourceCollection
    {
        $query = self::inStock(ProductQuery::build(new ProductFilters))
            ->whereColumn('prices.lowest_price_cents', '<', 'products.retail_price_cents')
            ->reorder()
            ->orderByRaw('prices.lowest_price_cents::numeric / products.retail_price_cents asc')
            ->orderByDesc('products.sales_count')
            ->orderBy('products.id');

        return $this->products($query, $request->limit());
    }

    /** Games and DLCs already released, newest first (no date or a future date left out). */
    public function newReleases(BlockLimitRequest $request): AnonymousResourceCollection
    {
        $query = self::inStock(ProductQuery::build(new ProductFilters(
            types: [ProductType::Game->value, ProductType::Dlc->value],
            sort: ProductSort::Newest,
        )))
            ->whereNotNull('products.release_date')
            ->where('products.release_date', '<=', today());

        return $this->products($query, $request->limit());
    }

    /**
     * @param  Builder<Product>  $query
     * @return Builder<Product>
     */
    private static function inStock(Builder $query): Builder
    {
        return $query->whereNotNull('prices.lowest_price_cents');
    }

    /** @param  Builder<Product>  $query */
    private function products(Builder $query, int $limit): AnonymousResourceCollection
    {
        return ProductListResource::collection($query->limit($limit)->get());
    }
}

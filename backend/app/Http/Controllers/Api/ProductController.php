<?php

namespace App\Http\Controllers\Api;

use App\Catalog\ProductFacets;
use App\Catalog\ProductFilters;
use App\Catalog\ProductQuery;
use App\Http\Controllers\Controller;
use App\Http\Requests\ProductIndexRequest;
use App\Http\Resources\ProductListResource;
use App\Http\Resources\ProductResource;
use App\Models\Product;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class ProductController extends Controller
{
    public const PER_PAGE = 24;

    /**
     * Store listing and search results: filters, sorting and pagination (see
     * ProductIndexRequest), plus result counts per filter option. A search that
     * finds nothing gets a "Did you mean" suggestion.
     */
    public function index(ProductIndexRequest $request): AnonymousResourceCollection
    {
        $filters = $request->filters();

        $products = ProductQuery::build($filters)
            ->paginate(self::PER_PAGE)
            ->withQueryString();

        $extra = ['facets' => ProductFacets::for($filters)];

        if (($search = $request->search()) !== null) {
            $extra['suggestion'] = $products->total() === 0 ? ProductQuery::closestName($search) : null;
        }

        return ProductListResource::collection($products)->additional($extra);
    }

    /**
     * Product page: details, base game or DLCs, and every offer that can be
     * bought right now (has an available key), cheapest first. A fixed number
     * of queries however many offers there are.
     */
    public function show(Product $product): ProductResource
    {
        $product->load([
            'genres' => fn ($genres) => $genres->orderBy('name'),
            'parent',
            'offers' => fn (HasMany $offers) => $offers
                ->select('offers.*')
                ->join('sellers', 'sellers.id', '=', 'offers.seller_id')
                ->whereHas('keys', fn (Builder $keys) => $keys->available())
                ->withAvailableStock()
                ->with(['seller', 'platform', 'region'])
                ->orderBy('offers.price_cents')
                ->orderByDesc('sellers.rating')
                ->orderBy('offers.id'),
        ]);

        // DLCs in the same card shape (and with the same prices) as the store.
        $product->setRelation('dlcs', ProductQuery::build(new ProductFilters)
            ->where('products.parent_id', $product->id)
            ->get());

        return new ProductResource($product);
    }
}

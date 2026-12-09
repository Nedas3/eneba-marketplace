<?php

namespace App\Http\Controllers\Api;

use App\Catalog\ProductFacets;
use App\Catalog\ProductQuery;
use App\Http\Controllers\Controller;
use App\Http\Requests\ProductIndexRequest;
use App\Http\Resources\ProductListResource;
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
}

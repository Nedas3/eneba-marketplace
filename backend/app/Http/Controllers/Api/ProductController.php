<?php

namespace App\Http\Controllers\Api;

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
     * ProductIndexRequest). A search that finds nothing gets a "Did you mean" suggestion.
     */
    public function index(ProductIndexRequest $request): AnonymousResourceCollection
    {
        $products = ProductQuery::build($request->filters())
            ->paginate(self::PER_PAGE)
            ->withQueryString();

        $collection = ProductListResource::collection($products);

        if (($search = $request->search()) !== null) {
            $collection->additional([
                'suggestion' => $products->total() === 0 ? ProductQuery::closestName($search) : null,
            ]);
        }

        return $collection;
    }
}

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

    /** Store listing: filters, sorting and pagination (see ProductIndexRequest). */
    public function index(ProductIndexRequest $request): AnonymousResourceCollection
    {
        $products = ProductQuery::build($request->filters())
            ->paginate(self::PER_PAGE)
            ->withQueryString();

        return ProductListResource::collection($products);
    }
}

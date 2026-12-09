<?php

namespace App\Http\Controllers\Api;

use App\Catalog\ProductFilters;
use App\Catalog\ProductQuery;
use App\Catalog\ProductSort;
use App\Http\Controllers\Controller;
use App\Http\Requests\SearchSuggestRequest;
use App\Http\Resources\SearchSuggestResource;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class SearchController extends Controller
{
    public const SUGGESTION_LIMIT = 8;

    /** Autocomplete for the header search box: best matches first, same matching as the store. */
    public function suggest(SearchSuggestRequest $request): AnonymousResourceCollection
    {
        $products = ProductQuery::build(new ProductFilters(search: $request->search(), sort: ProductSort::Relevance))
            ->limit(self::SUGGESTION_LIMIT)
            ->get();

        return SearchSuggestResource::collection($products);
    }
}

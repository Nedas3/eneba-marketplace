<?php

namespace App\Http\Controllers\Api;

use App\Catalog\ProductFilters;
use App\Catalog\ProductQuery;
use App\Enums\ProductType;
use App\Http\Controllers\Controller;
use App\Models\Genre;
use App\Models\Platform;
use App\Models\Region;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class FilterController extends Controller
{
    /** Every store filter option with its display name, so the frontend hardcodes none. */
    public function __invoke(): JsonResponse
    {
        $price = DB::query()
            ->fromSub(ProductQuery::lowestPrices(new ProductFilters), 'prices')
            ->selectRaw('min(lowest_price_cents) as min_cents, max(lowest_price_cents) as max_cents')
            ->first();

        return response()->json([
            'platforms' => Platform::query()->orderBy('id')->get(['slug', 'name']),
            'regions' => Region::query()->orderBy('id')->get(['slug', 'name']),
            'genres' => Genre::query()->orderBy('name')->get(['slug', 'name']),
            'types' => array_map(
                fn (ProductType $type) => ['value' => $type->value, 'label' => $type->label()],
                ProductType::cases(),
            ),
            'price' => [
                'min_cents' => $price->min_cents === null ? null : (int) $price->min_cents,
                'max_cents' => $price->max_cents === null ? null : (int) $price->max_cents,
            ],
        ]);
    }
}

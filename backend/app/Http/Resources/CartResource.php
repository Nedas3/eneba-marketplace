<?php

namespace App\Http\Resources;

use App\Models\CartItem;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * The whole cart. count is the number of keys in the cart (for the header
 * badge); total_cents only includes lines that are available.
 *
 * @property Collection<int, CartItem> $resource
 */
class CartResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $lines = CartItemResource::collection($this->resource)->resolve($request);

        return [
            'items' => $lines,
            'count' => array_sum(array_column($lines, 'quantity')),
            'total_cents' => array_sum(array_column(
                array_filter($lines, fn (array $line) => $line['available']),
                'line_total_cents',
            )),
        ];
    }
}

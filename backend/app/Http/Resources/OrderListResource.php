<?php

namespace App\Http\Resources;

use App\Models\Order;
use App\Models\OrderItem;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * One row of the order history. Expects items (with product:id,cover_image_url)
 * loaded. Never contains key codes.
 *
 * @mixin Order
 */
class OrderListResource extends JsonResource
{
    /** How many product names a row shows. */
    private const NAMES_SHOWN = 3;

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'status' => $this->currentStatus()->value,
            'total_cents' => $this->total_cents,
            'created_at' => $this->created_at->toIso8601String(),
            'paid_at' => $this->paid_at?->toIso8601String(),
            'key_count' => (int) $this->items->sum('quantity'),
            'product_names' => $this->items->take(self::NAMES_SHOWN)->map(fn (OrderItem $item) => $item->product_name)->all(),
            'more_products' => max(0, $this->items->count() - self::NAMES_SHOWN),
            'cover_image_url' => $this->items->first()?->product?->cover_image_url,
        ];
    }
}

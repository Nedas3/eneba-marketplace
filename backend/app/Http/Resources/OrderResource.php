<?php

namespace App\Http\Resources;

use App\Enums\OrderStatus;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\ProductKey;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * An order with its lines. Expects items (with product:id,slug,cover_image_url)
 * loaded. Status is the current one: an unpaid order past its hold is expired.
 * Key codes are included only for a paid order whose items.keys were loaded.
 *
 * @mixin Order
 */
class OrderResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $status = $this->currentStatus();

        return [
            'id' => $this->id,
            'status' => $status->value,
            'total_cents' => $this->total_cents,
            'created_at' => $this->created_at->toIso8601String(),
            'expires_at' => $status === OrderStatus::Pending ? $this->expiresAt()->toIso8601String() : null,
            'paid_at' => $this->paid_at?->toIso8601String(),
            'items' => $this->items->map(fn (OrderItem $item) => [
                'id' => $item->id,
                'offer_id' => $item->offer_id,
                'product' => [
                    'name' => $item->product_name,
                    'slug' => $item->product?->slug,
                    'cover_image_url' => $item->product?->cover_image_url,
                ],
                'seller_name' => $item->seller_name,
                'platform_name' => $item->platform_name,
                'region_name' => $item->region_name,
                'unit_price_cents' => $item->unit_price_cents,
                'quantity' => $item->quantity,
                'line_total_cents' => $item->unit_price_cents * $item->quantity,
                // Only on the order page of a paid order (OrderController::show loads them).
                'keys' => $this->when(
                    $status === OrderStatus::Fulfilled && $item->relationLoaded('keys'),
                    fn () => $item->keys->map(fn (ProductKey $key) => ['id' => $key->id, 'code' => $key->code])->all(),
                ),
            ])->all(),
        ];
    }
}

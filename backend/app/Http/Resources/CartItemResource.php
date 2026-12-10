<?php

namespace App\Http\Resources;

use App\Models\CartItem;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * One cart line. Expects the relations loaded by CartService::items().
 * A line is available when the offer still has enough keys for its quantity;
 * lines that are not stay in the cart so the user can see what changed.
 *
 * @mixin CartItem
 */
class CartItemResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $offer = $this->offer;
        $stock = (int) $offer->available_stock;

        return [
            'offer_id' => $offer->id,
            'quantity' => $this->quantity,
            'price_cents' => $offer->price_cents,
            'line_total_cents' => $offer->price_cents * $this->quantity,
            'stock' => $stock,
            'available' => $stock >= $this->quantity,
            'product' => [
                'slug' => $offer->product->slug,
                'name' => $offer->product->name,
                'type' => $offer->product->type->value,
                'cover_image_url' => $offer->product->cover_image_url,
            ],
            'seller' => ['name' => $offer->seller->name, 'rating' => (float) $offer->seller->rating],
            'platform' => ['slug' => $offer->platform->slug, 'name' => $offer->platform->name],
            'region' => ['slug' => $offer->region->slug, 'name' => $offer->region->name],
        ];
    }
}

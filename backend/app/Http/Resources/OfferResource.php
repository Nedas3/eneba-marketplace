<?php

namespace App\Http\Resources;

use App\Models\Offer;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * One seller's offer on the product page. Expects seller, platform and region
 * loaded and the available_stock count (Offer::withAvailableStock()).
 *
 * @mixin Offer
 */
class OfferResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'price_cents' => $this->price_cents,
            'stock' => (int) $this->available_stock,
            'seller' => [
                'slug' => $this->seller->slug,
                'name' => $this->seller->name,
                'rating' => (float) $this->seller->rating,
                'completed_sales' => $this->seller->completed_sales,
            ],
            'platform' => ['slug' => $this->platform->slug, 'name' => $this->platform->name],
            'region' => ['slug' => $this->region->slug, 'name' => $this->region->name],
        ];
    }
}

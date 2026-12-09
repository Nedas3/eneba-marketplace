<?php

namespace App\Http\Resources;

use App\Catalog\Pricing;
use App\Models\Genre;
use App\Models\Product;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Full product for the product page. Expects genres, parent and offers loaded
 * (offers purchasable only, cheapest first) and dlcs set from ProductQuery.
 *
 * @mixin Product
 */
class ProductResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        // Offers are sorted cheapest first, so the first one is the price shown in the store.
        $lowest = $this->offers->first()?->price_cents;

        return [
            'id' => $this->id,
            'slug' => $this->slug,
            'name' => $this->name,
            'type' => $this->type->value,
            'short_description' => $this->short_description,
            'description' => $this->description,
            'cover_image_url' => $this->cover_image_url,
            'screenshots' => $this->screenshots ?? [],
            'developer' => $this->developer,
            'publisher' => $this->publisher,
            'release_date' => $this->release_date?->toDateString(),
            'metacritic' => $this->metacritic,
            'genres' => $this->genres->map(fn (Genre $genre) => ['slug' => $genre->slug, 'name' => $genre->name])->values(),
            'retail_price_cents' => $this->retail_price_cents,
            'lowest_price_cents' => $lowest,
            'discount_percent' => Pricing::discountPercent($this->retail_price_cents, $lowest),
            'in_stock' => $lowest !== null,
            'parent' => $this->parent === null ? null : [
                'slug' => $this->parent->slug,
                'name' => $this->parent->name,
                'cover_image_url' => $this->parent->cover_image_url,
            ],
            'dlcs' => ProductListResource::collection($this->whenLoaded('dlcs')),
            'offers' => OfferResource::collection($this->offers),
        ];
    }
}

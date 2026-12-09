<?php

namespace App\Http\Resources;

use App\Models\Product;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A product card in the store listing. Expects the extra columns added by
 * App\Catalog\ProductQuery (lowest_price_cents, platform_slugs).
 *
 * @mixin Product
 */
class ProductListResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $lowest = $this->lowest_price_cents === null ? null : (int) $this->lowest_price_cents;

        return [
            'id' => $this->id,
            'slug' => $this->slug,
            'name' => $this->name,
            'type' => $this->type->value,
            'cover_image_url' => $this->cover_image_url,
            'lowest_price_cents' => $lowest,
            'retail_price_cents' => $this->retail_price_cents,
            'discount_percent' => $this->discountPercent($lowest),
            'platforms' => json_decode((string) $this->platform_slugs, true) ?? [],
            'in_stock' => $lowest !== null,
        ];
    }

    private function discountPercent(?int $lowest): int
    {
        if ($lowest === null || $this->retail_price_cents <= $lowest) {
            return 0;
        }

        return (int) round((1 - $lowest / $this->retail_price_cents) * 100);
    }
}

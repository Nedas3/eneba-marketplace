<?php

namespace App\Http\Resources;

use App\Models\Product;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * One autocomplete row: just enough for the search dropdown.
 *
 * @mixin Product
 */
class SearchSuggestResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'slug' => $this->slug,
            'name' => $this->name,
            'type' => $this->type->value,
            'cover_image_url' => $this->cover_image_url,
            'lowest_price_cents' => $this->lowest_price_cents === null ? null : (int) $this->lowest_price_cents,
        ];
    }
}

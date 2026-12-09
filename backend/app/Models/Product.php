<?php

namespace App\Models;

use App\Enums\ProductType;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable([
    'steam_app_id', 'slug', 'name', 'type', 'short_description', 'description',
    'cover_image_url', 'screenshots', 'developer', 'publisher', 'release_date',
    'retail_price_cents', 'metacritic', 'sales_count', 'parent_id',
])]
class Product extends Model
{
    use HasFactory;

    protected function casts(): array
    {
        return [
            'type' => ProductType::class,
            'screenshots' => 'array',
            'release_date' => 'date',
        ];
    }

    /** @return BelongsToMany<Genre, $this> */
    public function genres(): BelongsToMany
    {
        return $this->belongsToMany(Genre::class);
    }

    /** @return HasMany<Offer, $this> */
    public function offers(): HasMany
    {
        return $this->hasMany(Offer::class);
    }

    /** The base game, when this product is a DLC. @return BelongsTo<Product, $this> */
    public function parent(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'parent_id');
    }

    /** @return HasMany<Product, $this> */
    public function dlcs(): HasMany
    {
        return $this->hasMany(Product::class, 'parent_id');
    }

    public function getRouteKeyName(): string
    {
        return 'slug';
    }
}

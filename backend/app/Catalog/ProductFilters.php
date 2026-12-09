<?php

namespace App\Catalog;

/**
 * Validated store filters. Offer-level filters (platforms, regions) decide which
 * offers count for a product's price; product-level filters (genres, types)
 * decide which products are listed.
 */
final readonly class ProductFilters
{
    /**
     * @param  list<string>  $platforms  platform slugs
     * @param  list<string>  $regions  region slugs
     * @param  list<string>  $genres  genre slugs
     * @param  list<string>  $types  ProductType values
     */
    public function __construct(
        public array $platforms = [],
        public array $regions = [],
        public array $genres = [],
        public array $types = [],
        public ?int $priceMinCents = null,
        public ?int $priceMaxCents = null,
        public ProductSort $sort = ProductSort::Popular,
    ) {}

    public function hasOfferFilters(): bool
    {
        return $this->platforms !== [] || $this->regions !== [];
    }

    public function hasPriceFilter(): bool
    {
        return $this->priceMinCents !== null || $this->priceMaxCents !== null;
    }
}

<?php

namespace App\Enums;

/** Each homepage block type is served by its own endpoint: /api/blocks/{type}. */
enum HomepageBlockType: string
{
    case Banners = 'banners';
    case Bestsellers = 'bestsellers';
    case Deals = 'deals';
    case NewReleases = 'new-releases';

    /** Endpoint that feeds this block; product blocks get their configured size. */
    public function endpoint(int $limit): string
    {
        return $this === self::Banners
            ? "/api/blocks/{$this->value}"
            : "/api/blocks/{$this->value}?limit={$limit}";
    }
}

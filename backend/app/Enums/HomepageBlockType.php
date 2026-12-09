<?php

namespace App\Enums;

/** Each homepage block type is served by its own endpoint: /api/blocks/{type}. */
enum HomepageBlockType: string
{
    case Banners = 'banners';
    case Bestsellers = 'bestsellers';
    case Deals = 'deals';
    case NewReleases = 'new-releases';
}

<?php

namespace App\Catalog;

enum ProductSort: string
{
    case Popular = 'popular';
    case PriceAsc = 'price_asc';
    case PriceDesc = 'price_desc';
    case Newest = 'newest';
    case Name = 'name';
}

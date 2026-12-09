<?php

namespace App\Catalog;

final class Pricing
{
    /** Whole-percent saving of the lowest offer against the retail price; 0 when there is none. */
    public static function discountPercent(int $retailCents, ?int $lowestCents): int
    {
        if ($lowestCents === null || $retailCents <= $lowestCents) {
            return 0;
        }

        return (int) round((1 - $lowestCents / $retailCents) * 100);
    }
}

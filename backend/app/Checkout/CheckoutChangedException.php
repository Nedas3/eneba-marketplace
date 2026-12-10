<?php

namespace App\Checkout;

use RuntimeException;

/**
 * The cart is no longer what the user reviewed: prices changed, keys ran out
 * or the cart itself changed. Nothing was saved; the user should look again.
 */
final class CheckoutChangedException extends RuntimeException
{
    /**
     * @param  list<array<string, mixed>>  $changes
     */
    public function __construct(public readonly array $changes)
    {
        parent::__construct('Your cart changed. Please review it and try again.');
    }
}

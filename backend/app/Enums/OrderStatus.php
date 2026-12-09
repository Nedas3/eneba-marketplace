<?php

namespace App\Enums;

/**
 * pending   → created at checkout, keys reserved, waiting for payment
 * fulfilled → paid, keys assigned to the buyer
 * failed    → payment declined, keys released
 * expired   → reservation timed out before payment, keys released
 */
enum OrderStatus: string
{
    case Pending = 'pending';
    case Fulfilled = 'fulfilled';
    case Failed = 'failed';
    case Expired = 'expired';
}

<?php

namespace App\Policies;

use App\Models\Order;
use App\Models\User;

/** Orders, their keys and their payment belong to the buyer only. */
class OrderPolicy
{
    public function view(User $user, Order $order): bool
    {
        return $order->user_id === $user->id;
    }

    public function pay(User $user, Order $order): bool
    {
        return $order->user_id === $user->id;
    }
}

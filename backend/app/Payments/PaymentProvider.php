<?php

namespace App\Payments;

use App\Models\Order;

/**
 * Charges an order. The app only ever uses FakePaymentProvider; a real one
 * (e.g. Stripe in test mode) would implement this and be bound instead in
 * AppServiceProvider, without changes to the checkout code.
 */
interface PaymentProvider
{
    /** Whether this provider understands the payment method the client sent. */
    public function accepts(string $paymentMethod): bool;

    public function charge(Order $order, string $paymentMethod): PaymentResult;
}

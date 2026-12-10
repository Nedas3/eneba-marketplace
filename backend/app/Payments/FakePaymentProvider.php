<?php

namespace App\Payments;

use App\Models\Order;
use Illuminate\Support\Str;

/**
 * Simulated payments: no card data, no money. The payment method picks the
 * outcome, like Stripe's test cards (pm_card_visa, pm_card_chargeDeclined…).
 */
final class FakePaymentProvider implements PaymentProvider
{
    public const METHODS = ['test_success', 'test_card_declined', 'test_insufficient_funds'];

    public function accepts(string $paymentMethod): bool
    {
        return in_array($paymentMethod, self::METHODS, true);
    }

    public function charge(Order $order, string $paymentMethod): PaymentResult
    {
        return match ($paymentMethod) {
            'test_success' => PaymentResult::succeeded('fake_'.Str::lower(Str::random(16))),
            'test_card_declined' => PaymentResult::failed('card_declined', 'Your card was declined.'),
            'test_insufficient_funds' => PaymentResult::failed('insufficient_funds', 'Your card has insufficient funds.'),
        };
    }
}

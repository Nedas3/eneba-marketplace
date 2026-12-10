<?php

namespace App\Checkout;

use App\Models\Order;
use App\Payments\PaymentResult;

/** What happened when the user pressed Pay. */
final readonly class PaymentOutcome
{
    public const PAID = 'paid';

    public const ALREADY_PAID = 'already_paid';

    public const DECLINED = 'declined';

    public const EXPIRED = 'expired';

    public const NOT_PAYABLE = 'not_payable';

    public function __construct(
        public string $kind,
        public Order $order,
        public ?PaymentResult $payment = null,
    ) {}
}

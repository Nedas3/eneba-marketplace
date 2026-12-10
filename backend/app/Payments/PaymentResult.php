<?php

namespace App\Payments;

final readonly class PaymentResult
{
    private function __construct(
        public bool $succeeded,
        public ?string $reference = null,
        public ?string $failureCode = null,
        public ?string $failureMessage = null,
    ) {}

    public static function succeeded(string $reference): self
    {
        return new self(true, reference: $reference);
    }

    public static function failed(string $code, string $message): self
    {
        return new self(false, failureCode: $code, failureMessage: $message);
    }
}

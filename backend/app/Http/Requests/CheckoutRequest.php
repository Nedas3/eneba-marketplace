<?php

namespace App\Http\Requests;

use App\Cart\CartService;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

/**
 * POST /api/checkout. The body is the cart as the checkout page showed it;
 * the Idempotency-Key header identifies one checkout attempt.
 */
class CheckoutRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;    // the route requires auth:sanctum
    }

    protected function prepareForValidation(): void
    {
        $this->merge(['idempotency_key' => $this->header('Idempotency-Key')]);
    }

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'idempotency_key' => ['required', 'string', 'between:8,100', 'regex:/^[A-Za-z0-9_-]+$/'],
            'items' => ['required', 'array', 'list', 'min:1', 'max:'.CartService::MAX_MERGE_ITEMS],
            'items.*' => ['required', 'array'],
            'items.*.offer_id' => ['required', 'integer', 'min:1', 'distinct'],
            'items.*.quantity' => ['required', 'integer', 'min:1', 'max:'.CartService::MAX_QUANTITY],
            'items.*.price_cents' => ['required', 'integer', 'min:0'],
        ];
    }

    public function messages(): array
    {
        return [
            'idempotency_key.required' => 'The Idempotency-Key header is required.',
            'idempotency_key.*' => 'The Idempotency-Key header must be 8–100 letters, digits, "-" or "_".',
        ];
    }

    public function idempotencyKey(): string
    {
        return (string) $this->validated('idempotency_key');
    }

    /** @return list<array{offer_id: int, quantity: int, price_cents: int}> */
    public function reviewedItems(): array
    {
        return array_map(fn (array $item) => [
            'offer_id' => (int) $item['offer_id'],
            'quantity' => (int) $item['quantity'],
            'price_cents' => (int) $item['price_cents'],
        ], $this->validated('items'));
    }
}

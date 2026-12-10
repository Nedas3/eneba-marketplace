<?php

namespace App\Http\Requests;

use App\Cart\CartService;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

/** POST /api/cart/merge: the guest cart kept in the browser. */
class CartMergeRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;    // the route requires auth:sanctum
    }

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'items' => ['present', 'array', 'list', 'max:'.CartService::MAX_MERGE_ITEMS],
            'items.*' => ['required', 'array'],
            'items.*.offer_id' => ['required', 'integer', 'min:1'],
            'items.*.quantity' => ['required', 'integer', 'min:1', 'max:'.CartService::MAX_QUANTITY],
        ];
    }

    /** @return list<array{offer_id: int, quantity: int}> */
    public function items(): array
    {
        return array_map(
            fn (array $item) => ['offer_id' => (int) $item['offer_id'], 'quantity' => (int) $item['quantity']],
            $this->validated('items'),
        );
    }
}

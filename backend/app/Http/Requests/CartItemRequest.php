<?php

namespace App\Http\Requests;

use App\Cart\CartService;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

/** PUT /api/cart/items/{offer}: the new quantity of that line. */
class CartItemRequest extends FormRequest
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
            'quantity' => ['required', 'integer', 'min:1', 'max:'.CartService::MAX_QUANTITY],
        ];
    }

    public function quantity(): int
    {
        return (int) $this->validated('quantity');
    }
}

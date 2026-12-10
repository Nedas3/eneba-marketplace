<?php

namespace App\Http\Requests;

use App\Models\Order;
use App\Payments\PaymentProvider;
use Closure;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

/** POST /api/orders/{order}/pay */
class PayOrderRequest extends FormRequest
{
    /** Only the buyer may pay (403 otherwise), checked before the body is validated. */
    public function authorize(): bool
    {
        $order = $this->route('order');

        return $order instanceof Order && $this->user()->can('pay', $order);
    }

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'payment_method' => [
                'required',
                'string',
                'max:100',
                function (string $attribute, mixed $value, Closure $fail) {
                    if (is_string($value) && ! app(PaymentProvider::class)->accepts($value)) {
                        $fail('This payment method is not supported.');
                    }
                },
            ],
        ];
    }

    public function paymentMethod(): string
    {
        return (string) $this->validated('payment_method');
    }
}

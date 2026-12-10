<?php

namespace App\Http\Controllers\Api;

use App\Checkout\OrderPaymentService;
use App\Checkout\PaymentOutcome;
use App\Http\Controllers\Controller;
use App\Http\Requests\PayOrderRequest;
use App\Http\Resources\OrderResource;
use App\Models\Order;
use Illuminate\Http\JsonResponse;

class OrderPaymentController extends Controller
{
    /**
     * 200 paid (or already paid), 402 declined (keys released, cart kept),
     * 409 expired or no longer payable (check out again).
     */
    public function __invoke(PayOrderRequest $request, Order $order, OrderPaymentService $payments): JsonResponse
    {
        $outcome = $payments->pay($order, $request->paymentMethod());
        $resource = new OrderResource($outcome->order->load('items.product:id,slug,cover_image_url'));

        return match ($outcome->kind) {
            PaymentOutcome::PAID, PaymentOutcome::ALREADY_PAID => $resource->response(),
            PaymentOutcome::DECLINED => response()->json([
                'message' => $outcome->payment->failureMessage,
                'code' => $outcome->payment->failureCode,
                'data' => $resource,
            ], 402),
            PaymentOutcome::EXPIRED => response()->json([
                'message' => 'Your reservation expired. Please check out again.',
                'code' => 'expired',
                'data' => $resource,
            ], 409),
            PaymentOutcome::NOT_PAYABLE => response()->json([
                'message' => 'This order can no longer be paid. Please check out again.',
                'code' => 'not_payable',
                'data' => $resource,
            ], 409),
        };
    }
}

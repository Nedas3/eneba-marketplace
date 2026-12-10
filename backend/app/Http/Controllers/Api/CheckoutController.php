<?php

namespace App\Http\Controllers\Api;

use App\Cart\CartService;
use App\Checkout\CheckoutChangedException;
use App\Checkout\CheckoutService;
use App\Http\Controllers\Controller;
use App\Http\Requests\CheckoutRequest;
use App\Http\Resources\CartResource;
use App\Http\Resources\OrderResource;
use Illuminate\Http\JsonResponse;

class CheckoutController extends Controller
{
    /**
     * 201 with a new unpaid order (keys held), 200 with the same order when the
     * Idempotency-Key was used before, or 409 with what changed and the fresh cart.
     */
    public function __invoke(CheckoutRequest $request, CheckoutService $checkout, CartService $cart): JsonResponse
    {
        try {
            ['order' => $order, 'created' => $created] = $checkout->checkout(
                $request->user(),
                $request->idempotencyKey(),
                $request->reviewedItems(),
            );
        } catch (CheckoutChangedException $changed) {
            return response()->json([
                'message' => $changed->getMessage(),
                'changes' => $changed->changes,
                'cart' => new CartResource($cart->items($request->user())),
            ], 409);
        }

        $order->load('items.product:id,slug,cover_image_url');

        return (new OrderResource($order))->response()->setStatusCode($created ? 201 : 200);
    }
}

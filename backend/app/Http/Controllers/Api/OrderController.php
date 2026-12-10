<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\OrderListResource;
use App\Http\Resources\OrderResource;
use App\Models\Order;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Gate;

/** The signed-in user's order history and order pages (with keys once paid). */
class OrderController extends Controller
{
    public const PER_PAGE = 10;

    public function index(Request $request): AnonymousResourceCollection
    {
        $orders = $request->user()->orders()
            ->with('items:id,order_id,product_id,product_name,quantity', 'items.product:id,cover_image_url')
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate(self::PER_PAGE);

        return OrderListResource::collection($orders);
    }

    /** Buyer only (403). Contains key codes, so it must never be cached. */
    public function show(Order $order): JsonResponse
    {
        Gate::authorize('view', $order);

        $order->load([
            'items.product:id,slug,cover_image_url',
            'items.keys' => fn ($keys) => $keys->whereNotNull('sold_at')->orderBy('id'),
        ]);

        return (new OrderResource($order))
            ->response()
            ->header('Cache-Control', 'no-store, private');
    }
}

<?php

namespace App\Http\Controllers\Api;

use App\Cart\CartService;
use App\Http\Controllers\Controller;
use App\Http\Requests\CartItemRequest;
use App\Http\Requests\CartMergeRequest;
use App\Http\Resources\CartResource;
use App\Models\Offer;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/** The signed-in user's cart. Guests keep their cart in the browser and merge it at login. */
class CartController extends Controller
{
    public function __construct(private readonly CartService $cart) {}

    public function show(Request $request): CartResource
    {
        return new CartResource($this->cart->items($request->user()));
    }

    public function update(CartItemRequest $request, Offer $offer): CartResource
    {
        $this->cart->setQuantity($request->user(), $offer, $request->quantity());

        return new CartResource($this->cart->items($request->user()));
    }

    public function destroy(Request $request, int $offerId): Response
    {
        $this->cart->remove($request->user(), $offerId);

        return response()->noContent();
    }

    /** Responds with the merged cart plus the guest items that could not be added, each with a reason. */
    public function merge(CartMergeRequest $request): CartResource
    {
        $skipped = $this->cart->merge($request->user(), $request->items());

        return (new CartResource($this->cart->items($request->user())))->additional(['skipped' => $skipped]);
    }
}

<?php

namespace App\Cart;

use App\Models\CartItem;
use App\Models\Offer;
use App\Models\User;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * The signed-in user's cart. Prices and stock are always read live from the
 * offer; nothing is reserved until checkout. Writes are upserts on the
 * (user_id, offer_id) unique index, so two requests at the same time update
 * the same line instead of creating a duplicate or failing.
 */
final class CartService
{
    public const MAX_QUANTITY = 10;

    public const MAX_MERGE_ITEMS = 50;

    /**
     * Cart lines, oldest first, with everything the cart page shows. The
     * number of queries does not depend on the number of lines.
     *
     * @return Collection<int, CartItem>
     */
    public function items(User $user): Collection
    {
        return $user->cartItems()
            ->with([
                'offer' => fn ($offers) => $offers->withAvailableStock(),
                'offer.product:id,slug,name,type,cover_image_url',
                'offer.seller:id,name,rating',
                'offer.platform:id,slug,name',
                'offer.region:id,slug,name',
            ])
            ->orderBy('id')
            ->get();
    }

    /** Sets (not adds to) the quantity of one offer in the cart. */
    public function setQuantity(User $user, Offer $offer, int $quantity): void
    {
        $stock = $offer->keys()->available()->count();

        if ($stock === 0) {
            throw ValidationException::withMessages(['quantity' => 'This offer is sold out.']);
        }
        if ($quantity > $stock) {
            throw ValidationException::withMessages(['quantity' => "Only {$stock} left."]);
        }

        CartItem::upsert(
            [['user_id' => $user->id, 'offer_id' => $offer->id, 'quantity' => $quantity]],
            uniqueBy: ['user_id', 'offer_id'],
            update: ['quantity'],
        );
    }

    /** Removing a line that is not in the cart is not an error. */
    public function remove(User $user, int $offerId): void
    {
        $user->cartItems()->where('offer_id', $offerId)->delete();
    }

    /**
     * Adds a guest cart to the user's cart at login. When both contain the same
     * offer the larger quantity wins, so sending the same guest cart twice (a
     * retry) gives the same result. Quantities are capped by stock and by
     * MAX_QUANTITY. Offers that no longer exist or have no keys left are skipped.
     *
     * @param  list<array{offer_id: int, quantity: int}>  $guestItems
     * @return list<array{offer_id: int, reason: 'not_found'|'sold_out'}>
     */
    public function merge(User $user, array $guestItems): array
    {
        $wanted = [];
        foreach ($guestItems as $item) {
            $wanted[$item['offer_id']] = max($wanted[$item['offer_id']] ?? 0, $item['quantity']);
        }

        return DB::transaction(function () use ($user, $wanted) {
            $offers = Offer::query()->withAvailableStock()->whereKey(array_keys($wanted))->get()->keyBy('id');
            $existing = $user->cartItems()->whereIn('offer_id', array_keys($wanted))->pluck('quantity', 'offer_id');

            $rows = [];
            $skipped = [];
            foreach ($wanted as $offerId => $quantity) {
                $offer = $offers->get($offerId);
                if ($offer === null) {
                    $skipped[] = ['offer_id' => $offerId, 'reason' => 'not_found'];

                    continue;
                }
                $stock = (int) $offer->available_stock;
                if ($stock === 0) {
                    $skipped[] = ['offer_id' => $offerId, 'reason' => 'sold_out'];

                    continue;
                }
                $rows[] = [
                    'user_id' => $user->id,
                    'offer_id' => $offerId,
                    'quantity' => min(max($quantity, (int) ($existing[$offerId] ?? 0)), $stock, self::MAX_QUANTITY),
                ];
            }

            if ($rows !== []) {
                CartItem::upsert($rows, uniqueBy: ['user_id', 'offer_id'], update: ['quantity']);
            }

            return $skipped;
        });
    }
}

<?php

namespace App\Checkout;

use App\Enums\OrderStatus;
use App\Models\CartItem;
use App\Models\Order;
use App\Models\User;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Turns the user's cart into an unpaid order and holds its keys for
 * RESERVATION_MINUTES. Everything happens in one transaction:
 *
 * - One checkout per user at a time (advisory lock), and one order per
 *   Idempotency-Key: a double-click or a retry returns the same order; the
 *   same key with a different body is refused (422).
 * - Prices and stock are checked again; if anything differs from what the
 *   user reviewed, nothing is saved and the changes are reported.
 * - Keys are locked with FOR UPDATE SKIP LOCKED, so two buyers never get the
 *   same key and a checkout never waits for another one.
 * - A hold ends by itself: a key whose reserved_until is in the past counts as
 *   available again (ProductKey::available), so no cleanup job is needed.
 */
final class CheckoutService
{
    public const RESERVATION_MINUTES = 15;

    /** First half of the advisory lock key, so it can't clash with other locks. */
    private const LOCK_NAMESPACE = 6001;

    /**
     * @param  list<array{offer_id: int, quantity: int, price_cents: int}>  $reviewed  what the checkout page showed
     * @return array{order: Order, created: bool}
     *
     * @throws CheckoutChangedException
     */
    public function checkout(User $user, string $idempotencyKey, array $reviewed): array
    {
        return DB::transaction(function () use ($user, $idempotencyKey, $reviewed) {
            DB::select('select pg_advisory_xact_lock(?::int, ?::int)', [self::LOCK_NAMESPACE, $user->id]);

            $existing = $user->orders()->where('idempotency_key', $idempotencyKey)->first();
            if ($existing !== null) {
                $this->assertSameRequest($existing, $reviewed);

                return ['order' => $existing, 'created' => false];
            }

            $lines = $this->cartLines($user);
            $this->assertSameCart($lines, $reviewed);

            // The user's earlier unpaid order gives its keys back first, so they
            // can be used by this checkout (or by anyone else).
            $this->releasePendingOrders($user);

            $keys = $this->lockKeys($lines, now());
            $this->assertNothingChanged($lines, $reviewed, $keys);

            return ['order' => $this->createOrder($user, $idempotencyKey, $lines, $keys), 'created' => true];
        });
    }

    /**
     * A retry must send the same body as the attempt that created the order.
     * A different body under a used key is a client bug, so it is refused
     * instead of silently returning an order for other items.
     *
     * @param  list<array{offer_id: int, quantity: int, price_cents: int}>  $reviewed
     */
    private function assertSameRequest(Order $order, array $reviewed): void
    {
        $ordered = $order->items()->orderBy('offer_id')->get(['offer_id', 'quantity', 'unit_price_cents'])
            ->map(fn ($item) => [(int) $item->offer_id, (int) $item->quantity, (int) $item->unit_price_cents])
            ->all();
        $sent = collect($reviewed)->sortBy('offer_id')
            ->map(fn (array $item) => [$item['offer_id'], $item['quantity'], $item['price_cents']])
            ->values()->all();

        if ($ordered !== $sent) {
            throw ValidationException::withMessages([
                'idempotency_key' => 'This Idempotency-Key was already used for a different checkout. Start a new attempt.',
            ]);
        }
    }

    /** @return Collection<int, CartItem> */
    private function cartLines(User $user): Collection
    {
        return $user->cartItems()
            ->with([
                'offer:id,product_id,seller_id,platform_id,region_id,price_cents',
                'offer.product:id,name',
                'offer.seller:id,name',
                'offer.platform:id,name',
                'offer.region:id,name',
            ])
            ->orderBy('id')
            ->get();
    }

    /**
     * The cart must hold exactly the offers and quantities the user reviewed
     * (it may have been changed in another tab).
     *
     * @param  Collection<int, CartItem>  $lines
     * @param  list<array{offer_id: int, quantity: int, price_cents: int}>  $reviewed
     */
    private function assertSameCart(Collection $lines, array $reviewed): void
    {
        $cart = $lines->mapWithKeys(fn (CartItem $line) => [$line->offer_id => $line->quantity])->all();
        $seen = array_column($reviewed, 'quantity', 'offer_id');
        ksort($cart);
        ksort($seen);

        if ($cart !== $seen || count($seen) !== count($reviewed)) {
            throw new CheckoutChangedException([['type' => 'cart_changed']]);
        }
    }

    private function releasePendingOrders(User $user): void
    {
        $released = DB::select(
            'update orders set status = ?, updated_at = ? where user_id = ? and status = ? returning id',
            [OrderStatus::Expired->value, now(), $user->id, OrderStatus::Pending->value],
        );
        if ($released === []) {
            return;
        }

        DB::update(
            'update product_keys set reserved_until = null, order_item_id = null, updated_at = ?
             where sold_at is null and order_item_id in (select id from order_items where order_id = any(?::bigint[]))',
            [now(), '{'.implode(',', array_column($released, 'id')).'}'],
        );
    }

    /**
     * Locks up to the wanted number of available keys per offer, in one query.
     * Keys locked by another checkout right now are skipped, not waited for.
     * Times come from the app's clock (UTC, like the stored values), never the
     * database's now(): its session time zone may differ, and tests can move
     * the app's clock but not the database's.
     *
     * @param  Collection<int, CartItem>  $lines
     * @return array<int, list<int>> key ids per offer id
     */
    private function lockKeys(Collection $lines, CarbonInterface $now): array
    {
        $wanted = $lines->map(fn (CartItem $line) => '('.(int) $line->offer_id.'::bigint, '.(int) $line->quantity.'::int)')->implode(', ');

        $rows = DB::select(
            "select k.id, k.offer_id
             from (values {$wanted}) as want(offer_id, quantity)
             cross join lateral (
                 select id, offer_id from product_keys
                 where product_keys.offer_id = want.offer_id
                   and sold_at is null
                   and (reserved_until is null or reserved_until < ?)
                 order by id
                 limit want.quantity
                 for update skip locked
             ) k",
            [$now],
        );

        $keys = [];
        foreach ($rows as $row) {
            $keys[(int) $row->offer_id][] = (int) $row->id;
        }

        return $keys;
    }

    /**
     * @param  Collection<int, CartItem>  $lines
     * @param  list<array{offer_id: int, quantity: int, price_cents: int}>  $reviewed
     * @param  array<int, list<int>>  $keys
     */
    private function assertNothingChanged(Collection $lines, array $reviewed, array $keys): void
    {
        $reviewedPrices = array_column($reviewed, 'price_cents', 'offer_id');
        $changes = [];

        foreach ($lines as $line) {
            $offer = $line->offer;
            if ($offer->price_cents !== $reviewedPrices[$line->offer_id]) {
                $changes[] = [
                    'type' => 'price_changed',
                    'offer_id' => $offer->id,
                    'product_name' => $offer->product->name,
                    'old_price_cents' => $reviewedPrices[$line->offer_id],
                    'new_price_cents' => $offer->price_cents,
                ];
            }
            $available = count($keys[$offer->id] ?? []);
            if ($available < $line->quantity) {
                $changes[] = [
                    'type' => 'out_of_stock',
                    'offer_id' => $offer->id,
                    'product_name' => $offer->product->name,
                    'requested' => $line->quantity,
                    'available' => $available,
                ];
            }
        }

        if ($changes !== []) {
            throw new CheckoutChangedException($changes);
        }
    }

    /**
     * @param  Collection<int, CartItem>  $lines
     * @param  array<int, list<int>>  $keys
     */
    private function createOrder(User $user, string $idempotencyKey, Collection $lines, array $keys): Order
    {
        $order = $user->orders()->make([
            'status' => OrderStatus::Pending,
            'total_cents' => $lines->sum(fn (CartItem $line) => $line->offer->price_cents * $line->quantity),
            'idempotency_key' => $idempotencyKey,
        ]);
        // Whole seconds, as stored: the key hold and Order::expiresAt() then end at the same moment.
        $order->created_at = now()->startOfSecond();
        $order->save();

        // Order lines keep a copy of names and prices, so history stays correct
        // if the offer changes later. One insert for all lines.
        $now = $order->created_at;
        $order->items()->insert($lines->map(fn (CartItem $line) => [
            'order_id' => $order->id,
            'offer_id' => $line->offer_id,
            'product_id' => $line->offer->product_id,
            'product_name' => $line->offer->product->name,
            'seller_name' => $line->offer->seller->name,
            'platform_name' => $line->offer->platform->name,
            'region_name' => $line->offer->region->name,
            'unit_price_cents' => $line->offer->price_cents,
            'quantity' => $line->quantity,
            'created_at' => $now,
            'updated_at' => $now,
        ])->all());

        // Hold the keys for this order's lines (each offer appears once per order).
        DB::update(
            'update product_keys set order_item_id = order_items.id, reserved_until = ?, updated_at = ?
             from order_items
             where order_items.order_id = ? and order_items.offer_id = product_keys.offer_id
               and product_keys.id = any(?::bigint[])',
            [$order->expiresAt(), now(), $order->id, '{'.implode(',', array_merge(...array_values($keys))).'}'],
        );

        return $order;
    }
}

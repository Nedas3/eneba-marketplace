<?php

namespace App\Checkout;

use App\Enums\OrderStatus;
use App\Models\CartItem;
use App\Models\Order;
use App\Payments\PaymentProvider;
use Illuminate\Support\Facades\DB;

/**
 * Pays an unpaid order. The order row is locked for the whole payment, so two
 * Pay clicks run one after the other: the second finds the order paid and
 * gets it back without a second charge.
 *
 * An order can only be paid while it still holds all its keys. Past its hold
 * (or if any key was taken after the hold ended) it is marked expired and
 * the provider is never called.
 */
final class OrderPaymentService
{
    public function __construct(private readonly PaymentProvider $provider) {}

    public function pay(Order $order, string $paymentMethod): PaymentOutcome
    {
        return DB::transaction(function () use ($order, $paymentMethod) {
            $order = Order::query()->whereKey($order->id)->lockForUpdate()->firstOrFail();

            if ($order->status === OrderStatus::Fulfilled) {
                return new PaymentOutcome(PaymentOutcome::ALREADY_PAID, $order);
            }
            if ($order->status !== OrderStatus::Pending) {
                return new PaymentOutcome(PaymentOutcome::NOT_PAYABLE, $order);
            }

            $now = now();
            $items = $order->items()->get(['id', 'offer_id', 'quantity']);
            $itemIds = '{'.$items->pluck('id')->implode(',').'}';

            // Lock the keys this order still holds, so no checkout can take them
            // while the payment is running, even if the hold ends meanwhile.
            $heldKeys = array_column(DB::select(
                'select id from product_keys
                 where order_item_id = any(?::bigint[]) and sold_at is null and reserved_until > ?
                 for update',
                [$itemIds, $now],
            ), 'id');

            if ($order->expiresAt()->lessThanOrEqualTo($now) || count($heldKeys) !== (int) $items->sum('quantity')) {
                $this->close($order, OrderStatus::Expired, $itemIds);

                return new PaymentOutcome(PaymentOutcome::EXPIRED, $order);
            }

            $payment = $this->provider->charge($order, $paymentMethod);

            if (! $payment->succeeded) {
                $this->close($order, OrderStatus::Failed, $itemIds);

                return new PaymentOutcome(PaymentOutcome::DECLINED, $order, $payment);
            }

            DB::update(
                'update product_keys set sold_at = ?, reserved_until = null, updated_at = ? where id = any(?::bigint[])',
                [$now, $now, '{'.implode(',', $heldKeys).'}'],
            );
            $order->update([
                'status' => OrderStatus::Fulfilled,
                'payment_reference' => $payment->reference,
                'paid_at' => $now,
            ]);
            // Bought offers leave the cart; anything added since checkout stays.
            CartItem::query()
                ->where('user_id', $order->user_id)
                ->whereIn('offer_id', $items->pluck('offer_id')->filter()->all())
                ->delete();

            return new PaymentOutcome(PaymentOutcome::PAID, $order, $payment);
        });
    }

    /**
     * Ends an unpaid order and gives back the keys it still points at. Keys
     * another buyer took after the hold ended point at their order, not this
     * one, so they are not touched.
     */
    private function close(Order $order, OrderStatus $status, string $itemIds): void
    {
        DB::update(
            'update product_keys set reserved_until = null, order_item_id = null, updated_at = ?
             where sold_at is null and order_item_id = any(?::bigint[])',
            [now(), $itemIds],
        );
        $order->update(['status' => $status]);
    }
}

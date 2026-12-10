<?php

namespace App\Models;

use App\Checkout\CheckoutService;
use App\Enums\OrderStatus;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['user_id', 'status', 'total_cents', 'idempotency_key', 'payment_reference', 'paid_at'])]
class Order extends Model
{
    use HasFactory;

    protected function casts(): array
    {
        return [
            'status' => OrderStatus::class,
            'paid_at' => 'datetime',
        ];
    }

    /** When the key hold of an unpaid order ends. */
    public function expiresAt(): CarbonInterface
    {
        return $this->created_at->copy()->addMinutes(CheckoutService::RESERVATION_MINUTES);
    }

    /** The stored status, except that an unpaid order past its hold counts as expired. */
    public function currentStatus(): OrderStatus
    {
        return $this->status === OrderStatus::Pending && $this->expiresAt()->isPast()
            ? OrderStatus::Expired
            : $this->status;
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** @return HasMany<OrderItem, $this> */
    public function items(): HasMany
    {
        return $this->hasMany(OrderItem::class);
    }
}

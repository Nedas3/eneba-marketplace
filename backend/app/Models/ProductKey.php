<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A digital key. The code is encrypted at rest (APP_KEY) and hidden from
 * serialization; it is only revealed explicitly to the buyer of a fulfilled order.
 */
#[Fillable(['offer_id', 'code', 'order_item_id', 'reserved_until', 'sold_at'])]
#[Hidden(['code'])]
class ProductKey extends Model
{
    use HasFactory;

    protected function casts(): array
    {
        return [
            'code' => 'encrypted',
            'reserved_until' => 'datetime',
            'sold_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<Offer, $this> */
    public function offer(): BelongsTo
    {
        return $this->belongsTo(Offer::class);
    }

    /** @return BelongsTo<OrderItem, $this> */
    public function orderItem(): BelongsTo
    {
        return $this->belongsTo(OrderItem::class);
    }

    /**
     * Not sold, and not held by an unexpired reservation. Expired reservations
     * count as available again, so no cleanup job is needed.
     */
    #[Scope]
    protected function available(Builder $query): void
    {
        $query->whereNull('sold_at')
            ->where(fn (Builder $q) => $q->whereNull('reserved_until')->orWhere('reserved_until', '<', now()));
    }
}

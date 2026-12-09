<?php

namespace Tests\Feature;

use App\Models\Offer;
use App\Models\ProductKey;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ProductKeyAvailabilityTest extends TestCase
{
    use RefreshDatabase;

    public function test_available_scope_excludes_sold_and_actively_reserved_keys(): void
    {
        $offer = Offer::factory()->create();

        $free = ProductKey::factory()->for($offer)->create();
        $expiredReservation = ProductKey::factory()->for($offer)->reservedUntil(now()->subMinute())->create();
        ProductKey::factory()->for($offer)->sold()->create();
        ProductKey::factory()->for($offer)->reservedUntil(now()->addMinutes(10))->create();

        $available = ProductKey::query()->available()->pluck('id')->sort()->values()->all();

        $this->assertSame([$free->id, $expiredReservation->id], $available);
    }

    public function test_offer_stock_counts_only_available_keys(): void
    {
        $offer = Offer::factory()->create();
        ProductKey::factory()->count(3)->for($offer)->create();
        ProductKey::factory()->count(2)->for($offer)->sold()->create();
        ProductKey::factory()->for($offer)->reservedUntil(now()->addMinutes(5))->create();

        $this->assertSame(3, Offer::query()->withAvailableStock()->find($offer->id)->available_stock);
    }

    public function test_key_codes_are_encrypted_at_rest_and_hidden_from_serialization(): void
    {
        $key = ProductKey::factory()->create(['code' => 'ABCDE-FGHJK-LMNPQ']);

        $stored = DB::table('product_keys')->where('id', $key->id)->value('code');
        $this->assertNotSame('ABCDE-FGHJK-LMNPQ', $stored);
        $this->assertSame('ABCDE-FGHJK-LMNPQ', $key->fresh()->code);
        $this->assertArrayNotHasKey('code', $key->toArray());
    }
}

<?php

namespace Tests\Feature;

use App\Models\CartItem;
use App\Models\Offer;
use App\Models\Order;
use App\Models\ProductKey;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTruncation;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * Another buyer's checkout is simulated by a second database connection that
 * holds a row lock on a key, the way a parallel CheckoutService transaction
 * would. Data must be committed for that connection to see it, so this class
 * truncates tables instead of wrapping each test in a transaction.
 */
class CheckoutConcurrencyTest extends TestCase
{
    use DatabaseTruncation;

    protected function tearDown(): void
    {
        DB::connection('other_buyer')->rollBack();
        DB::purge('other_buyer');

        // The data was committed: empty every table so the next test classes
        // (which expect an empty database) don't see it.
        $tables = collect(DB::select("select tablename from pg_tables where schemaname = 'public' and tablename <> 'migrations'"))
            ->map(fn ($table) => '"'.$table->tablename.'"')
            ->implode(', ');
        DB::statement("truncate {$tables} restart identity cascade");

        parent::tearDown();
    }

    public function test_skips_a_key_locked_by_another_checkout_instead_of_waiting(): void
    {
        [$offer, $keys] = $this->offerWithKeys(2);
        $this->otherBuyerLocks($keys[0]);

        $this->checkoutOne($offer)->assertCreated();

        $held = ProductKey::query()->whereNotNull('order_item_id')->pluck('id')->all();
        $this->assertSame([$keys[1]], $held, 'gets the unlocked key, not the one the other buyer holds');
    }

    public function test_reports_no_stock_when_the_only_key_is_being_bought(): void
    {
        [$offer, $keys] = $this->offerWithKeys(1);
        $this->otherBuyerLocks($keys[0]);

        $started = microtime(true);
        $this->checkoutOne($offer)->assertStatus(409)->assertJsonPath('changes.0.available', 0);

        $this->assertLessThan(2, microtime(true) - $started, 'must not wait for the other checkout');
        $this->assertSame(0, Order::count());
    }

    /** @return array{Offer, list<int>} */
    private function offerWithKeys(int $count): array
    {
        $offer = Offer::factory()->create(['price_cents' => 1000]);
        $keys = ProductKey::factory()->count($count)->for($offer)->create()->pluck('id')->sort()->values()->all();

        return [$offer, $keys];
    }

    private function otherBuyerLocks(int $keyId): void
    {
        config(['database.connections.other_buyer' => config('database.connections.'.config('database.default'))]);
        $other = DB::connection('other_buyer');
        $other->beginTransaction();
        $other->select('select id from product_keys where id = ? for update', [$keyId]);
    }

    private function checkoutOne(Offer $offer): TestResponse
    {
        $user = User::factory()->create();
        CartItem::create(['user_id' => $user->id, 'offer_id' => $offer->id, 'quantity' => 1]);
        Sanctum::actingAs($user);

        return $this->postJson(
            '/api/checkout',
            ['items' => [['offer_id' => $offer->id, 'quantity' => 1, 'price_cents' => 1000]]],
            ['Idempotency-Key' => 'attempt-0001'],
        );
    }
}

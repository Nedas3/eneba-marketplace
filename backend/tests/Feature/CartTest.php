<?php

namespace Tests\Feature;

use App\Models\CartItem;
use App\Models\Offer;
use App\Models\Product;
use App\Models\ProductKey;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class CartTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        $this->user = User::factory()->create();
    }

    public function test_cart_requires_login(): void
    {
        $offer = $this->offer();

        $this->getJson('/api/cart')->assertUnauthorized();
        $this->putJson("/api/cart/items/{$offer->id}", ['quantity' => 1])->assertUnauthorized();
        $this->deleteJson("/api/cart/items/{$offer->id}")->assertUnauthorized();
        $this->postJson('/api/cart/merge', ['items' => []])->assertUnauthorized();
    }

    public function test_empty_cart(): void
    {
        Sanctum::actingAs($this->user);

        $this->getJson('/api/cart')
            ->assertOk()
            ->assertExactJson(['data' => ['items' => [], 'count' => 0, 'total_cents' => 0]]);
    }

    public function test_adding_an_offer_returns_the_cart_with_details(): void
    {
        Sanctum::actingAs($this->user);
        $product = Product::factory()->create(['slug' => 'elden-ring', 'name' => 'ELDEN RING']);
        $offer = $this->offer(price: 2499, keys: 5, product: $product);

        $this->putJson("/api/cart/items/{$offer->id}", ['quantity' => 2])
            ->assertOk()
            ->assertJsonPath('data.count', 2)
            ->assertJsonPath('data.total_cents', 4998)
            ->assertJsonPath('data.items.0.offer_id', $offer->id)
            ->assertJsonPath('data.items.0.quantity', 2)
            ->assertJsonPath('data.items.0.price_cents', 2499)
            ->assertJsonPath('data.items.0.line_total_cents', 4998)
            ->assertJsonPath('data.items.0.stock', 5)
            ->assertJsonPath('data.items.0.available', true)
            ->assertJsonPath('data.items.0.product.slug', 'elden-ring')
            ->assertJsonPath('data.items.0.product.name', 'ELDEN RING')
            ->assertJsonPath('data.items.0.seller.name', $offer->seller->name)
            ->assertJsonPath('data.items.0.platform.slug', $offer->platform->slug)
            ->assertJsonPath('data.items.0.region.slug', $offer->region->slug);
    }

    public function test_put_sets_the_quantity_instead_of_adding(): void
    {
        Sanctum::actingAs($this->user);
        $offer = $this->offer(keys: 5);

        $this->putJson("/api/cart/items/{$offer->id}", ['quantity' => 3])->assertOk();
        $this->putJson("/api/cart/items/{$offer->id}", ['quantity' => 1])
            ->assertOk()
            ->assertJsonPath('data.items.0.quantity', 1);

        $this->assertSame(1, CartItem::count());
    }

    public function test_quantity_cannot_exceed_available_stock(): void
    {
        Sanctum::actingAs($this->user);
        $offer = $this->offer(keys: 2);
        ProductKey::factory()->for($offer)->sold()->create();
        ProductKey::factory()->for($offer)->reservedUntil(now()->addMinutes(10))->create();

        $this->putJson("/api/cart/items/{$offer->id}", ['quantity' => 3])
            ->assertUnprocessable()
            ->assertJsonPath('errors.quantity.0', 'Only 2 left.');
        $this->assertSame(0, CartItem::count());
    }

    public function test_sold_out_offer_cannot_be_added(): void
    {
        Sanctum::actingAs($this->user);
        $offer = $this->offer(keys: 0);
        ProductKey::factory()->for($offer)->sold()->create();

        $this->putJson("/api/cart/items/{$offer->id}", ['quantity' => 1])
            ->assertUnprocessable()
            ->assertJsonPath('errors.quantity.0', 'This offer is sold out.');
    }

    public function test_quantity_must_be_between_1_and_10(): void
    {
        Sanctum::actingAs($this->user);
        $offer = $this->offer(keys: 20);

        foreach ([0, 11, 'two', null] as $quantity) {
            $this->putJson("/api/cart/items/{$offer->id}", ['quantity' => $quantity])
                ->assertUnprocessable()
                ->assertJsonValidationErrors('quantity');
        }
        $this->putJson("/api/cart/items/{$offer->id}", ['quantity' => 10])->assertOk();
    }

    public function test_unknown_offer_is_not_found(): void
    {
        Sanctum::actingAs($this->user);

        $this->putJson('/api/cart/items/999999', ['quantity' => 1])
            ->assertNotFound()
            ->assertExactJson(['message' => 'Not found.']);
        $this->putJson('/api/cart/items/abc', ['quantity' => 1])->assertNotFound();
    }

    public function test_delete_removes_only_that_line_and_is_idempotent(): void
    {
        Sanctum::actingAs($this->user);
        $keep = $this->offer();
        $remove = $this->offer();
        $this->line($this->user, $keep);
        $this->line($this->user, $remove);
        $other = User::factory()->create();
        $this->line($other, $remove);

        $this->deleteJson("/api/cart/items/{$remove->id}")->assertNoContent();
        $this->deleteJson("/api/cart/items/{$remove->id}")->assertNoContent();
        $this->deleteJson('/api/cart/items/999999')->assertNoContent();

        $this->assertSame([$keep->id], $this->user->cartItems()->pluck('offer_id')->all());
        $this->assertSame(1, $other->cartItems()->count());
    }

    public function test_users_only_see_their_own_cart(): void
    {
        $other = User::factory()->create();
        $this->line($other, $this->offer());
        $mine = $this->offer();
        $this->line($this->user, $mine);
        Sanctum::actingAs($this->user);

        $this->getJson('/api/cart')
            ->assertOk()
            ->assertJsonCount(1, 'data.items')
            ->assertJsonPath('data.items.0.offer_id', $mine->id);
    }

    public function test_lines_without_enough_stock_stay_but_are_not_in_the_total(): void
    {
        Sanctum::actingAs($this->user);
        $fine = $this->offer(price: 1000, keys: 3);
        $soldOut = $this->offer(price: 2000, keys: 0);
        $short = $this->offer(price: 500, keys: 1);
        $this->line($this->user, $fine, 2);
        $this->line($this->user, $soldOut, 1);
        $this->line($this->user, $short, 3);

        $this->getJson('/api/cart')
            ->assertOk()
            ->assertJsonPath('data.items.0.available', true)
            ->assertJsonPath('data.items.1.available', false)
            ->assertJsonPath('data.items.1.stock', 0)
            ->assertJsonPath('data.items.2.available', false)
            ->assertJsonPath('data.items.2.stock', 1)
            ->assertJsonPath('data.count', 6)
            ->assertJsonPath('data.total_cents', 2000);
    }

    public function test_merge_keeps_the_larger_quantity_and_caps_by_stock(): void
    {
        Sanctum::actingAs($this->user);
        $both = $this->offer(keys: 10);
        $guestOnly = $this->offer(keys: 10);
        $lowStock = $this->offer(keys: 2);
        $accountOnly = $this->offer(keys: 10);
        $this->line($this->user, $both, 4);
        $this->line($this->user, $accountOnly, 1);

        $this->postJson('/api/cart/merge', ['items' => [
            ['offer_id' => $both->id, 'quantity' => 2],
            ['offer_id' => $guestOnly->id, 'quantity' => 3],
            ['offer_id' => $lowStock->id, 'quantity' => 5],
        ]])->assertOk()->assertJsonPath('skipped', []);

        $this->assertSame(
            [$both->id => 4, $guestOnly->id => 3, $lowStock->id => 2, $accountOnly->id => 1],
            $this->user->cartItems()->orderBy('offer_id')->pluck('quantity', 'offer_id')->all(),
        );
    }

    public function test_merge_skips_missing_and_sold_out_offers_with_a_reason(): void
    {
        Sanctum::actingAs($this->user);
        $fine = $this->offer();
        $soldOut = $this->offer(keys: 0);

        $this->postJson('/api/cart/merge', ['items' => [
            ['offer_id' => $fine->id, 'quantity' => 1],
            ['offer_id' => 999999, 'quantity' => 1],
            ['offer_id' => $soldOut->id, 'quantity' => 1],
        ]])
            ->assertOk()
            ->assertJsonPath('skipped', [
                ['offer_id' => 999999, 'reason' => 'not_found'],
                ['offer_id' => $soldOut->id, 'reason' => 'sold_out'],
            ])
            ->assertJsonCount(1, 'data.items')
            ->assertJsonPath('data.items.0.offer_id', $fine->id);
    }

    public function test_merging_the_same_guest_cart_twice_gives_the_same_cart(): void
    {
        Sanctum::actingAs($this->user);
        $offer = $this->offer(keys: 5);
        $guest = ['items' => [
            ['offer_id' => $offer->id, 'quantity' => 2],
            ['offer_id' => $offer->id, 'quantity' => 3],    // duplicates collapse to the larger
        ]];

        $first = $this->postJson('/api/cart/merge', $guest)->assertOk()->json('data');
        $second = $this->postJson('/api/cart/merge', $guest)->assertOk()->json('data');

        $this->assertSame($first, $second);
        $this->assertSame(3, $first['items'][0]['quantity']);
        $this->assertSame(1, CartItem::count());
    }

    public function test_merge_validates_the_guest_cart(): void
    {
        Sanctum::actingAs($this->user);
        $tooMany = array_fill(0, 51, ['offer_id' => 1, 'quantity' => 1]);

        $this->postJson('/api/cart/merge', [])->assertJsonValidationErrors('items');
        $this->postJson('/api/cart/merge', ['items' => $tooMany])->assertJsonValidationErrors('items');
        $this->postJson('/api/cart/merge', ['items' => [['offer_id' => 1, 'quantity' => 11]]])
            ->assertJsonValidationErrors('items.0.quantity');
        $this->postJson('/api/cart/merge', ['items' => [['quantity' => 1]]])
            ->assertJsonValidationErrors('items.0.offer_id');
        $this->postJson('/api/cart/merge', ['items' => []])->assertOk()->assertJsonPath('skipped', []);
    }

    public function test_database_refuses_duplicate_cart_lines(): void
    {
        $offer = $this->offer();
        $this->line($this->user, $offer);

        $this->expectException(UniqueConstraintViolationException::class);
        $this->line($this->user, $offer);
    }

    public function test_query_count_does_not_grow_with_the_cart(): void
    {
        Sanctum::actingAs($this->user);
        $this->line($this->user, $this->offer());
        $few = $this->queriesForCart();

        foreach (range(1, 5) as $i) {
            $this->line($this->user, $this->offer());
        }

        $this->assertSame($few, $this->queriesForCart());
    }

    private function queriesForCart(): int
    {
        DB::flushQueryLog();
        DB::enableQueryLog();
        $this->getJson('/api/cart')->assertOk();
        DB::disableQueryLog();

        return count(DB::getQueryLog());
    }

    private function offer(int $price = 1000, int $keys = 1, ?Product $product = null): Offer
    {
        $offer = Offer::factory()->create([
            'price_cents' => $price,
            'product_id' => ($product ?? Product::factory()->create())->id,
        ]);
        ProductKey::factory()->count($keys)->for($offer)->create();

        return $offer;
    }

    private function line(User $user, Offer $offer, int $quantity = 1): CartItem
    {
        return CartItem::create(['user_id' => $user->id, 'offer_id' => $offer->id, 'quantity' => $quantity]);
    }
}

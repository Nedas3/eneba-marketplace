<?php

namespace Tests\Feature;

use App\Checkout\CheckoutService;
use App\Enums\OrderStatus;
use App\Models\CartItem;
use App\Models\Offer;
use App\Models\Order;
use App\Models\Product;
use App\Models\ProductKey;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class CheckoutTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        $this->user = User::factory()->create();
    }

    public function test_checkout_requires_login(): void
    {
        $this->postJson('/api/checkout', ['items' => []], ['Idempotency-Key' => 'attempt-0001'])->assertUnauthorized();
    }

    public function test_creates_an_unpaid_order_and_holds_the_keys(): void
    {
        Sanctum::actingAs($this->user);
        $product = Product::factory()->create(['name' => 'ELDEN RING']);
        $eldenRing = $this->offer(price: 1999, keys: 3, product: $product);
        $hades = $this->offer(price: 1500, keys: 1);
        $this->toCart($eldenRing, 2);
        $this->toCart($hades, 1);

        $this->travelTo(now()->startOfSecond());
        $response = $this->checkout()->assertCreated();

        $order = Order::sole();
        $response->assertJsonPath('data.id', $order->id)
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonPath('data.total_cents', 2 * 1999 + 1500)
            ->assertJsonPath('data.expires_at', now()->addMinutes(15)->toIso8601String())
            ->assertJsonPath('data.items.0.product.name', 'ELDEN RING')
            ->assertJsonPath('data.items.0.product.slug', $product->slug)
            ->assertJsonPath('data.items.0.seller_name', $eldenRing->seller->name)
            ->assertJsonPath('data.items.0.platform_name', $eldenRing->platform->name)
            ->assertJsonPath('data.items.0.unit_price_cents', 1999)
            ->assertJsonPath('data.items.0.quantity', 2)
            ->assertJsonPath('data.items.0.line_total_cents', 3998);

        $held = ProductKey::query()->whereNotNull('order_item_id')->get();
        $this->assertCount(3, $held);
        $this->assertTrue($held->every(fn (ProductKey $key) => $key->reserved_until->equalTo(now()->addMinutes(15))));
        $this->assertSame(2, $eldenRing->keys()->whereNotNull('order_item_id')->count());
        $this->assertSame(1, $eldenRing->keys()->available()->count());
        $this->assertSame(0, $hades->keys()->available()->count());
        $this->assertSame(2, CartItem::count(), 'the cart is only cleared after payment');
    }

    public function test_the_same_idempotency_key_returns_the_same_order(): void
    {
        Sanctum::actingAs($this->user);
        $offer = $this->offer(keys: 5);
        $this->toCart($offer, 2);

        $first = $this->checkout(key: 'attempt-1234')->assertCreated()->json('data');
        $second = $this->checkout(key: 'attempt-1234')->assertOk()->json('data');

        $this->assertSame($first, $second);
        $this->assertSame(1, Order::count());
        $this->assertSame(2, $offer->keys()->whereNotNull('order_item_id')->count());
    }

    public function test_the_same_idempotency_key_with_a_different_body_is_refused(): void
    {
        Sanctum::actingAs($this->user);
        $offer = $this->offer(price: 1000, keys: 5);
        $this->toCart($offer, 2);
        $sent = $this->reviewed();
        $this->checkout($sent, key: 'attempt-1234')->assertCreated();

        $differentQuantity = [['offer_id' => $offer->id, 'quantity' => 1, 'price_cents' => 1000]];
        $differentPrice = [['offer_id' => $offer->id, 'quantity' => 2, 'price_cents' => 999]];
        $extraItem = [...$sent, ['offer_id' => $this->offer()->id, 'quantity' => 1, 'price_cents' => 1000]];

        foreach ([$differentQuantity, $differentPrice, $extraItem] as $body) {
            $this->checkout($body, key: 'attempt-1234')
                ->assertUnprocessable()
                ->assertJsonPath('errors.idempotency_key.0', 'This Idempotency-Key was already used for a different checkout. Start a new attempt.');
        }

        $this->checkout($sent, key: 'attempt-1234')->assertOk();
        $this->assertSame(1, Order::count());
        $this->assertSame(2, $offer->keys()->whereNotNull('order_item_id')->count());
    }

    public function test_reports_a_changed_price_and_saves_nothing(): void
    {
        Sanctum::actingAs($this->user);
        $product = Product::factory()->create(['name' => 'Hades']);
        $offer = $this->offer(price: 1500, keys: 2, product: $product);
        $this->toCart($offer, 1);
        $reviewed = $this->reviewed();
        $offer->update(['price_cents' => 1700]);

        $this->checkout($reviewed)
            ->assertStatus(409)
            ->assertJsonPath('changes', [[
                'type' => 'price_changed',
                'offer_id' => $offer->id,
                'product_name' => 'Hades',
                'old_price_cents' => 1500,
                'new_price_cents' => 1700,
            ]])
            ->assertJsonPath('cart.items.0.price_cents', 1700);

        $this->assertNothingSaved();
    }

    public function test_reports_missing_stock_and_saves_nothing(): void
    {
        Sanctum::actingAs($this->user);
        $fine = $this->offer(keys: 3);
        $short = $this->offer(keys: 3, product: Product::factory()->create(['name' => 'Hollow Knight']));
        $this->toCart($fine, 1);
        $this->toCart($short, 3);
        $short->keys()->limit(2)->get()->each->update(['sold_at' => now()]);

        $this->checkout()
            ->assertStatus(409)
            ->assertJsonPath('changes', [[
                'type' => 'out_of_stock',
                'offer_id' => $short->id,
                'product_name' => 'Hollow Knight',
                'requested' => 3,
                'available' => 1,
            ]]);

        $this->assertNothingSaved();
    }

    public function test_reports_a_cart_changed_elsewhere(): void
    {
        Sanctum::actingAs($this->user);
        $offer = $this->offer(keys: 5);
        $this->toCart($offer, 1);
        $reviewed = $this->reviewed();
        CartItem::query()->update(['quantity' => 2]);    // another tab

        $this->checkout($reviewed)->assertStatus(409)->assertJsonPath('changes', [['type' => 'cart_changed']]);

        $this->toCart($this->offer(), 1);
        $this->checkout(array_merge($reviewed, [['offer_id' => 999999, 'quantity' => 1, 'price_cents' => 100]]))
            ->assertStatus(409)
            ->assertJsonPath('changes', [['type' => 'cart_changed']]);

        $this->assertNothingSaved();
    }

    public function test_keys_held_by_another_unpaid_order_are_not_reused_but_expired_holds_are(): void
    {
        $offer = $this->offer(keys: 2);
        $first = User::factory()->create();
        $second = User::factory()->create();
        $third = User::factory()->create();

        Sanctum::actingAs($first);
        $this->toCart($offer, 1, $first);
        $this->checkout()->assertCreated();

        Sanctum::actingAs($second);
        $this->toCart($offer, 2, $second);
        fwrite(STDERR, json_encode(['keys' => DB::select('select id, order_item_id, reserved_until, sold_at, now() as db_now from product_keys'), 'orders' => DB::select('select id, user_id, status from orders')]).PHP_EOL);
        $r = $this->checkout();
        fwrite(STDERR, $r->getContent().PHP_EOL);
        $r->assertStatus(409)->assertJsonPath('changes.0.available', 1);

        // 15 minutes later the first hold has ended by itself.
        $this->travel(CheckoutService::RESERVATION_MINUTES + 1)->minutes();
        $this->checkout()->assertCreated();
        $this->assertSame(0, $offer->keys()->available()->count());
        $this->assertSame('expired', $this->getOrderStatus($first));

        Sanctum::actingAs($third);
        $this->toCart($offer, 1, $third);
        $this->checkout()->assertStatus(409)->assertJsonPath('changes.0.available', 0);
    }

    public function test_a_new_checkout_releases_the_users_earlier_unpaid_order(): void
    {
        Sanctum::actingAs($this->user);
        $offer = $this->offer(keys: 2);
        $this->toCart($offer, 2);
        $earlier = $this->checkout(key: 'attempt-aaaa')->assertCreated()->json('data.id');

        // Same cart, new attempt: the earlier order's keys are free to use again.
        $this->checkout(key: 'attempt-bbbb')->assertCreated();

        $this->assertSame(OrderStatus::Expired, Order::find($earlier)->status);
        $this->assertSame(2, Order::count());
        $this->assertSame(0, ProductKey::query()->whereHas('orderItem', fn ($q) => $q->where('order_id', $earlier))->count());
        $this->assertSame(0, $offer->keys()->available()->count());
    }

    public function test_validates_the_request(): void
    {
        Sanctum::actingAs($this->user);
        $offer = $this->offer();
        $this->toCart($offer, 1);
        $items = $this->reviewed();

        $this->postJson('/api/checkout', ['items' => $items])->assertJsonValidationErrors('idempotency_key');
        $this->checkout($items, key: 'short')->assertJsonValidationErrors('idempotency_key');
        $this->checkout($items, key: 'has spaces in it')->assertJsonValidationErrors('idempotency_key');
        $this->checkout([])->assertJsonValidationErrors('items');
        $this->checkout([['offer_id' => $offer->id, 'quantity' => 11, 'price_cents' => 100]])
            ->assertJsonValidationErrors('items.0.quantity');
        $this->checkout([$items[0], $items[0]])->assertJsonValidationErrors('items.0.offer_id');
        $this->checkout([['offer_id' => $offer->id, 'quantity' => 1]])->assertJsonValidationErrors('items.0.price_cents');

        $this->assertNothingSaved();
    }

    public function test_query_count_does_not_grow_with_the_order(): void
    {
        $small = User::factory()->create();
        $this->toCart($this->offer(), 1, $small);
        $large = User::factory()->create();
        foreach (range(1, 5) as $i) {
            $this->toCart($this->offer(keys: 2), 2, $large);
        }

        $this->assertSame($this->queriesForCheckout($small), $this->queriesForCheckout($large));
    }

    private function queriesForCheckout(User $user): int
    {
        Sanctum::actingAs($user);
        $items = $this->reviewed($user);
        DB::flushQueryLog();
        DB::enableQueryLog();
        $this->checkout($items)->assertCreated();
        DB::disableQueryLog();

        return count(DB::getQueryLog());
    }

    private function getOrderStatus(User $user): string
    {
        return Order::query()->where('user_id', $user->id)->sole()->currentStatus()->value;
    }

    /** @param list<array{offer_id: int, quantity: int, price_cents: int}>|null $items */
    private function checkout(?array $items = null, string $key = 'attempt-0001'): TestResponse
    {
        return $this->postJson('/api/checkout', ['items' => $items ?? $this->reviewed()], ['Idempotency-Key' => $key]);
    }

    /** The cart as the checkout page would show it. */
    private function reviewed(?User $user = null): array
    {
        $user ??= auth()->user() ?? $this->user;

        return CartItem::query()->where('user_id', $user->id)->with('offer')->orderBy('id')->get()
            ->map(fn (CartItem $line) => [
                'offer_id' => $line->offer_id,
                'quantity' => $line->quantity,
                'price_cents' => $line->offer->price_cents,
            ])->all();
    }

    private function assertNothingSaved(): void
    {
        $this->assertSame(0, Order::count());
        $this->assertSame(0, DB::table('order_items')->count());
        $this->assertSame(0, ProductKey::query()->whereNotNull('reserved_until')->count());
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

    private function toCart(Offer $offer, int $quantity, ?User $user = null): void
    {
        CartItem::create(['user_id' => ($user ?? $this->user)->id, 'offer_id' => $offer->id, 'quantity' => $quantity]);
    }
}

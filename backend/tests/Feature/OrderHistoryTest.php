<?php

namespace Tests\Feature;

use App\Checkout\CheckoutService;
use App\Models\CartItem;
use App\Models\Offer;
use App\Models\Order;
use App\Models\Product;
use App\Models\ProductKey;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class OrderHistoryTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        $this->user = User::factory()->create();
    }

    public function test_orders_require_login(): void
    {
        $this->getJson('/api/orders')->assertUnauthorized();
        $this->getJson('/api/orders/1')->assertUnauthorized();
    }

    public function test_history_lists_only_my_orders_newest_first_without_codes(): void
    {
        $paid = $this->order([[$this->offer(keys: 2, name: 'ELDEN RING', price: 1999), 2]], pay: 'test_success');
        $this->travel(1)->minutes();
        $declined = $this->order([[$this->offer(name: 'Hades'), 1]], pay: 'test_card_declined');
        $this->travel(1)->minutes();
        $pending = $this->order([[$this->offer(name: 'Celeste'), 1], [$this->offer(keys: 3, name: 'Hollow Knight'), 3]]);
        $this->order([[$this->offer()]], user: User::factory()->create(), pay: 'test_success');

        Sanctum::actingAs($this->user);
        $response = $this->getJson('/api/orders')->assertOk();

        $this->assertSame([$pending->id, $declined->id, $paid->id], array_column($response->json('data'), 'id'));
        $response->assertJsonPath('data.0.status', 'pending')
            ->assertJsonPath('data.0.key_count', 4)
            ->assertJsonPath('data.0.product_names', ['Celeste', 'Hollow Knight'])
            ->assertJsonPath('data.1.status', 'failed')
            ->assertJsonPath('data.2.status', 'fulfilled')
            ->assertJsonPath('data.2.total_cents', 3998)
            ->assertJsonPath('data.2.paid_at', $paid->fresh()->paid_at->toIso8601String())
            ->assertJsonPath('meta.total', 3);

        $codes = ProductKey::query()->whereNotNull('sold_at')->get()->pluck('code');
        $this->assertNotEmpty($codes);
        foreach ($codes as $code) {
            $this->assertStringNotContainsString($code, $response->getContent());
        }
    }

    public function test_history_shows_a_stale_unpaid_order_as_expired_and_paginates(): void
    {
        $stale = $this->order([[$this->offer()]]);
        $this->travel(CheckoutService::RESERVATION_MINUTES + 1)->minutes();

        Sanctum::actingAs($this->user);
        $this->getJson('/api/orders')->assertOk()->assertJsonPath('data.0.status', 'expired');
        $this->assertSame('pending', $stale->fresh()->status->value, 'reading does not write');

        foreach (range(1, 11) as $i) {
            Order::create(['user_id' => $this->user->id, 'status' => 'failed', 'total_cents' => 100, 'idempotency_key' => "old-order-{$i}"]);
        }
        $this->getJson('/api/orders?page=2')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('meta.last_page', 2);
    }

    public function test_a_paid_order_shows_its_keys(): void
    {
        $product = Product::factory()->create(['name' => 'ELDEN RING', 'slug' => 'elden-ring']);
        $offer = $this->offer(keys: 3, product: $product);
        $order = $this->order([[$offer, 2]], pay: 'test_success');
        $bought = $offer->keys()->whereNotNull('sold_at')->orderBy('id')->get();

        Sanctum::actingAs($this->user);
        $response = $this->getJson("/api/orders/{$order->id}")
            ->assertOk()
            ->assertHeader('Cache-Control', 'no-store, private')
            ->assertJsonPath('data.status', 'fulfilled')
            ->assertJsonPath('data.items.0.product.name', 'ELDEN RING')
            ->assertJsonPath('data.items.0.product.slug', 'elden-ring');

        $this->assertSame(
            $bought->map(fn (ProductKey $key) => ['id' => $key->id, 'code' => $key->code])->all(),
            $response->json('data.items.0.keys'),
        );
        $this->assertMatchesRegularExpression('/^[A-Z0-9]{5}(-[A-Z0-9]{5}){2}$/', $response->json('data.items.0.keys.0.code'));
    }

    public function test_unpaid_and_failed_orders_have_no_keys(): void
    {
        $pending = $this->order([[$this->offer()]]);
        $failed = $this->order([[$this->offer()]], pay: 'test_card_declined');

        Sanctum::actingAs($this->user);
        foreach ([$pending, $failed] as $order) {
            $response = $this->getJson("/api/orders/{$order->id}")->assertOk();
            $this->assertArrayNotHasKey('keys', $response->json('data.items.0'));
        }
    }

    public function test_another_users_order_is_forbidden(): void
    {
        $theirs = $this->order([[$this->offer()]], user: User::factory()->create(), pay: 'test_success');

        Sanctum::actingAs($this->user);
        $this->getJson("/api/orders/{$theirs->id}")->assertForbidden()->assertJsonMissingPath('data');
        $this->getJson('/api/orders/999999')->assertNotFound();
        $this->getJson('/api/orders/abc')->assertNotFound();
    }

    public function test_query_counts_do_not_grow(): void
    {
        $small = $this->order([[$this->offer(keys: 1), 1]], pay: 'test_success');
        $large = $this->order([[$this->offer(keys: 3), 3], [$this->offer(keys: 2), 2], [$this->offer(keys: 1), 1]], pay: 'test_success');

        Sanctum::actingAs($this->user);
        $this->assertSame($this->queries("/api/orders/{$small->id}"), $this->queries("/api/orders/{$large->id}"));

        $fewOrders = $this->queries('/api/orders');
        foreach (range(1, 4) as $i) {
            $this->order([[$this->offer(keys: 2), 2]], pay: 'test_success');
        }
        Sanctum::actingAs($this->user);
        $this->assertSame($fewOrders, $this->queries('/api/orders'));
    }

    private function queries(string $url): int
    {
        DB::flushQueryLog();
        DB::enableQueryLog();
        $this->getJson($url)->assertOk();
        DB::disableQueryLog();

        return count(DB::getQueryLog());
    }

    /**
     * Checks out through the API (and pays when asked).
     *
     * @param  list<array{0: Offer, 1?: int}>  $lines
     */
    private function order(array $lines, ?User $user = null, ?string $pay = null): Order
    {
        $user ??= $this->user;
        Sanctum::actingAs($user);
        CartItem::query()->where('user_id', $user->id)->delete();
        $items = [];
        foreach ($lines as $line) {
            [$offer, $quantity] = [$line[0], $line[1] ?? 1];
            CartItem::create(['user_id' => $user->id, 'offer_id' => $offer->id, 'quantity' => $quantity]);
            $items[] = ['offer_id' => $offer->id, 'quantity' => $quantity, 'price_cents' => $offer->price_cents];
        }
        $id = $this->postJson('/api/checkout', ['items' => $items], ['Idempotency-Key' => 'attempt-'.uniqid()])
            ->assertCreated()->json('data.id');
        if ($pay !== null) {
            $this->postJson("/api/orders/{$id}/pay", ['payment_method' => $pay]);
        }

        return Order::findOrFail($id);
    }

    private function offer(int $keys = 1, int $price = 1000, ?string $name = null, ?Product $product = null): Offer
    {
        $product ??= Product::factory()->create($name ? ['name' => $name] : []);
        $offer = Offer::factory()->create(['price_cents' => $price, 'product_id' => $product->id]);
        ProductKey::factory()->count($keys)->for($offer)->create();

        return $offer;
    }
}

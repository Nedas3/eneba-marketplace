<?php

namespace Tests\Feature;

use App\Checkout\CheckoutService;
use App\Enums\OrderStatus;
use App\Models\CartItem;
use App\Models\Offer;
use App\Models\Order;
use App\Models\ProductKey;
use App\Models\User;
use App\Payments\FakePaymentProvider;
use App\Payments\PaymentProvider;
use App\Payments\PaymentResult;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Laravel\Sanctum\Sanctum;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class OrderPaymentTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    /** Counts charges; outcomes come from the fake provider. */
    private PaymentProvider $spy;

    protected function setUp(): void
    {
        parent::setUp();
        $this->user = User::factory()->create();
        $this->spy = new class implements PaymentProvider
        {
            public int $charges = 0;

            public function accepts(string $paymentMethod): bool
            {
                return (new FakePaymentProvider)->accepts($paymentMethod);
            }

            public function charge(Order $order, string $paymentMethod): PaymentResult
            {
                $this->charges++;

                return (new FakePaymentProvider)->charge($order, $paymentMethod);
            }
        };
        $this->app->instance(PaymentProvider::class, $this->spy);
    }

    public function test_paying_requires_login(): void
    {
        $this->postJson('/api/orders/1/pay', ['payment_method' => 'test_success'])->assertUnauthorized();
    }

    public function test_a_successful_payment_sells_the_keys_and_clears_those_cart_lines(): void
    {
        $offer = $this->offer(keys: 3);
        $order = $this->checkedOut($this->user, $offer, 2);
        $addedLater = $this->offer();
        CartItem::create(['user_id' => $this->user->id, 'offer_id' => $addedLater->id, 'quantity' => 1]);

        $response = $this->pay($order)
            ->assertOk()
            ->assertJsonPath('data.status', 'fulfilled')
            ->assertJsonPath('data.expires_at', null);

        $order->refresh();
        $this->assertSame(OrderStatus::Fulfilled, $order->status);
        $this->assertStringStartsWith('fake_', $order->payment_reference);
        $this->assertNotNull($order->paid_at);
        $this->assertSame($order->paid_at->toIso8601String(), $response->json('data.paid_at'));

        $sold = $offer->keys()->whereNotNull('sold_at')->get();
        $this->assertCount(2, $sold);
        $this->assertTrue($sold->every(fn (ProductKey $key) => $key->reserved_until === null && $key->order_item_id !== null));
        $this->assertSame(1, $offer->keys()->available()->count());
        $this->assertSame([$addedLater->id], CartItem::pluck('offer_id')->all(), 'only the bought offer leaves the cart');
        $this->assertSame(1, $this->spy->charges);
    }

    /** @return array<string, array{string, string, string}> */
    public static function declines(): array
    {
        return [
            'card declined' => ['test_card_declined', 'card_declined', 'Your card was declined.'],
            'insufficient funds' => ['test_insufficient_funds', 'insufficient_funds', 'Your card has insufficient funds.'],
        ];
    }

    #[DataProvider('declines')]
    public function test_a_declined_payment_releases_the_keys_and_keeps_the_cart(string $method, string $code, string $message): void
    {
        $offer = $this->offer(keys: 2);
        $order = $this->checkedOut($this->user, $offer, 2);

        $this->pay($order, $method)
            ->assertStatus(402)
            ->assertJsonPath('code', $code)
            ->assertJsonPath('message', $message)
            ->assertJsonPath('data.status', 'failed');

        $this->assertSame(OrderStatus::Failed, $order->fresh()->status);
        $this->assertSame(2, $offer->keys()->available()->count());
        $this->assertSame(0, $offer->keys()->whereNotNull('order_item_id')->count());
        $this->assertSame(1, CartItem::count(), 'the cart stays so the user can try again');
    }

    public function test_paying_twice_charges_once(): void
    {
        $order = $this->checkedOut($this->user, $this->offer(keys: 1), 1);

        $first = $this->pay($order)->assertOk()->json('data');
        $second = $this->pay($order)->assertOk()->json('data');

        $this->assertSame($first, $second);
        $this->assertSame(1, $this->spy->charges);
    }

    public function test_a_failed_order_cannot_be_paid(): void
    {
        $order = $this->checkedOut($this->user, $this->offer(keys: 1), 1);
        $this->pay($order, 'test_card_declined')->assertStatus(402);

        $this->pay($order)
            ->assertStatus(409)
            ->assertJsonPath('code', 'not_payable')
            ->assertJsonPath('message', 'This order can no longer be paid. Please check out again.');
        $this->assertSame(1, $this->spy->charges);
    }

    public function test_an_order_released_by_a_newer_checkout_cannot_be_paid(): void
    {
        $offer = $this->offer(keys: 2);
        $older = $this->checkedOut($this->user, $offer, 1, key: 'attempt-old1');
        $this->checkedOut($this->user, $offer, 1, key: 'attempt-new1');

        $this->pay($older)->assertStatus(409)->assertJsonPath('code', 'not_payable');
        $this->assertSame(0, $this->spy->charges);
    }

    public function test_an_expired_order_is_rejected_without_charging(): void
    {
        $offer = $this->offer(keys: 2);
        $order = $this->checkedOut($this->user, $offer, 2);

        $this->travel(CheckoutService::RESERVATION_MINUTES + 1)->minutes();

        $this->pay($order)
            ->assertStatus(409)
            ->assertJsonPath('code', 'expired')
            ->assertJsonPath('message', 'Your reservation expired. Please check out again.')
            ->assertJsonPath('data.status', 'expired');

        $this->assertSame(0, $this->spy->charges);
        $this->assertSame(OrderStatus::Expired, $order->fresh()->status, 'stored, not only shown');
        $this->assertSame(0, $offer->keys()->whereNotNull('order_item_id')->count());
        $this->assertSame(0, $offer->keys()->whereNotNull('sold_at')->count());

        $this->pay($order)->assertStatus(409)->assertJsonPath('code', 'not_payable');
        $this->assertSame(0, $this->spy->charges);
    }

    public function test_an_expired_order_whose_key_was_taken_cannot_be_paid_and_leaves_the_new_hold_alone(): void
    {
        $offer = $this->offer(keys: 1);
        $order = $this->checkedOut($this->user, $offer, 1);

        $this->travel(CheckoutService::RESERVATION_MINUTES + 1)->minutes();
        $other = User::factory()->create();
        $theirs = $this->checkedOut($other, $offer, 1);

        Sanctum::actingAs($this->user);
        $this->pay($order)->assertStatus(409)->assertJsonPath('code', 'expired');

        $key = $offer->keys()->sole();
        $this->assertSame($theirs->items()->sole()->id, $key->order_item_id, "the other buyer's hold is untouched");
        $this->assertTrue($key->reserved_until->isFuture());
        $this->assertSame(0, $this->spy->charges);
    }

    public function test_an_order_can_be_paid_until_its_hold_ends(): void
    {
        $order = $this->checkedOut($this->user, $this->offer(keys: 1), 1);

        $this->travel(CheckoutService::RESERVATION_MINUTES - 1)->minutes();

        $this->pay($order)->assertOk()->assertJsonPath('data.status', 'fulfilled');
    }

    public function test_only_the_buyer_can_pay(): void
    {
        $order = $this->checkedOut($this->user, $this->offer(keys: 1), 1);
        Sanctum::actingAs(User::factory()->create());

        $this->pay($order)->assertForbidden();
        $this->postJson("/api/orders/{$order->id}/pay", [])->assertForbidden();    // before validation
        $this->assertSame(OrderStatus::Pending, $order->fresh()->status);
        $this->assertSame(0, $this->spy->charges);
    }

    public function test_unknown_orders_are_not_found(): void
    {
        Sanctum::actingAs($this->user);

        $this->postJson('/api/orders/999999/pay', ['payment_method' => 'test_success'])->assertNotFound();
        $this->postJson('/api/orders/abc/pay', ['payment_method' => 'test_success'])->assertNotFound();
    }

    public function test_the_payment_method_must_be_supported(): void
    {
        $order = $this->checkedOut($this->user, $this->offer(keys: 1), 1);

        $this->pay($order, 'pm_card_visa')
            ->assertUnprocessable()
            ->assertJsonPath('errors.payment_method.0', 'This payment method is not supported.');
        $this->postJson("/api/orders/{$order->id}/pay", [])->assertJsonValidationErrors('payment_method');
        $this->assertSame(0, $this->spy->charges);
    }

    private function pay(Order $order, string $method = 'test_success'): TestResponse
    {
        return $this->postJson("/api/orders/{$order->id}/pay", ['payment_method' => $method]);
    }

    /** Puts the offer in the user's cart and checks out through the API. */
    private function checkedOut(User $user, Offer $offer, int $quantity, string $key = 'attempt-0001'): Order
    {
        Sanctum::actingAs($user);
        CartItem::query()->where('user_id', $user->id)->delete();
        CartItem::create(['user_id' => $user->id, 'offer_id' => $offer->id, 'quantity' => $quantity]);
        $id = $this->postJson(
            '/api/checkout',
            ['items' => [['offer_id' => $offer->id, 'quantity' => $quantity, 'price_cents' => $offer->price_cents]]],
            ['Idempotency-Key' => $key],
        )->assertCreated()->json('data.id');

        return Order::findOrFail($id);
    }

    private function offer(int $keys = 1): Offer
    {
        $offer = Offer::factory()->create(['price_cents' => 1000]);
        ProductKey::factory()->count($keys)->for($offer)->create();

        return $offer;
    }
}

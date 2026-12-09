<?php

namespace Tests\Feature;

use App\Enums\ProductType;
use App\Models\Genre;
use App\Models\Offer;
use App\Models\Platform;
use App\Models\Product;
use App\Models\ProductKey;
use App\Models\Region;
use App\Models\Seller;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

class ProductIndexTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        foreach (['steam' => 'Steam', 'xbox' => 'Xbox'] as $slug => $name) {
            Platform::factory()->create(['slug' => $slug, 'name' => $name]);
        }
        foreach (['global' => 'Global', 'europe' => 'Europe'] as $slug => $name) {
            Region::factory()->create(['slug' => $slug, 'name' => $name]);
        }
    }

    public function test_lowest_price_only_counts_offers_with_an_available_key(): void
    {
        $product = Product::factory()->create(['retail_price_cents' => 2000]);
        $this->offer($product, price: 500, keys: 0);                          // no keys
        $soldOut = $this->offer($product, price: 800, keys: 0);
        ProductKey::factory()->for($soldOut)->sold()->create();               // only a sold key
        $this->offer($product, price: 1000, keys: 1);                         // the real cheapest

        $this->list()->assertJsonPath('data.0.lowest_price_cents', 1000)
            ->assertJsonPath('data.0.discount_percent', 50)
            ->assertJsonPath('data.0.in_stock', true);
    }

    public function test_out_of_stock_products_are_listed_without_a_price(): void
    {
        $product = Product::factory()->create();
        $this->offer($product, price: 500, keys: 0);

        $this->list()->assertJsonPath('data.0.lowest_price_cents', null)
            ->assertJsonPath('data.0.in_stock', false)
            ->assertJsonPath('data.0.discount_percent', 0);
    }

    public function test_platform_filter_limits_products_and_the_price_shown(): void
    {
        $both = Product::factory()->create(['name' => 'Both']);
        $this->offer($both, platform: 'steam', price: 500);
        $this->offer($both, platform: 'xbox', price: 900);
        $steamOnly = Product::factory()->create(['name' => 'Steam only']);
        $this->offer($steamOnly, platform: 'steam', price: 300);

        $this->list('platform=xbox')
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.name', 'Both')
            ->assertJsonPath('data.0.lowest_price_cents', 900)
            ->assertJsonPath('data.0.platforms', ['steam', 'xbox']);

        $this->list('platform=steam,xbox&sort=price_asc')
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.1.lowest_price_cents', 500);
    }

    public function test_region_filter(): void
    {
        $eu = Product::factory()->create(['name' => 'EU key']);
        $this->offer($eu, region: 'europe');
        $global = Product::factory()->create(['name' => 'Global key']);
        $this->offer($global, region: 'global');

        $this->list('region=europe')->assertJsonCount(1, 'data')->assertJsonPath('data.0.name', 'EU key');
    }

    public function test_price_range_is_in_euros_and_excludes_out_of_stock_products(): void
    {
        foreach ([500, 800, 1200] as $price) {
            $this->offer(Product::factory()->create(['name' => "Costs {$price}"]), price: $price);
        }
        $this->offer(Product::factory()->create(['name' => 'Out of stock']), keys: 0);

        $this->list('price_min=6&price_max=9.99')
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.name', 'Costs 800');

        $this->list('price_max=100')->assertJsonCount(3, 'data');
    }

    public function test_genre_and_type_filters(): void
    {
        $rpg = Genre::factory()->create(['slug' => 'rpg']);
        $game = Product::factory()->create(['name' => 'RPG game']);
        $game->genres()->attach($rpg);
        Product::factory()->create(['name' => 'Gift card', 'type' => ProductType::GiftCard]);

        $this->list('genre=rpg')->assertJsonCount(1, 'data')->assertJsonPath('data.0.name', 'RPG game');
        $this->list('type=gift_card')->assertJsonCount(1, 'data')->assertJsonPath('data.0.name', 'Gift card');
        $this->list('type=game,gift_card')->assertJsonCount(2, 'data');
    }

    public function test_sort_orders(): void
    {
        $cheap = Product::factory()->create(['name' => 'banana', 'sales_count' => 10, 'release_date' => '2020-01-01']);
        $this->offer($cheap, price: 300);
        $pricey = Product::factory()->create(['name' => 'Apple', 'sales_count' => 50, 'release_date' => '2024-01-01']);
        $this->offer($pricey, price: 900);
        $none = Product::factory()->create(['name' => 'cherry', 'sales_count' => 30, 'release_date' => null]);
        $this->offer($none, keys: 0);

        $names = fn (string $sort) => array_column($this->list("sort={$sort}")->json('data'), 'name');

        $this->assertSame(['Apple', 'cherry', 'banana'], $names('popular'));
        $this->assertSame(['banana', 'Apple', 'cherry'], $names('price_asc'));   // out of stock last
        $this->assertSame(['Apple', 'banana', 'cherry'], $names('price_desc'));  // out of stock last
        $this->assertSame(['Apple', 'banana', 'cherry'], $names('newest'));      // no date last
        $this->assertSame(['Apple', 'banana', 'cherry'], $names('name'));        // case-insensitive
    }

    public function test_pagination(): void
    {
        Product::factory()->count(30)->create();

        $this->list('page=2')
            ->assertJsonCount(6, 'data')
            ->assertJsonPath('meta.total', 30)
            ->assertJsonPath('meta.per_page', 24)
            ->assertJsonPath('meta.last_page', 2);
    }

    public function test_invalid_parameters_are_rejected(): void
    {
        foreach ([
            'sort=cheapest',
            'price_min=50&price_max=10',
            'price_min=abc',
            'type=book',
            'platform=Steam!',
            'page=0',
        ] as $query) {
            $this->getJson("/api/products?{$query}")->assertUnprocessable();
        }
    }

    private function list(string $query = ''): TestResponse
    {
        return $this->getJson("/api/products?{$query}")->assertOk();
    }

    private function offer(Product $product, string $platform = 'steam', string $region = 'global', int $price = 1000, int $keys = 1): Offer
    {
        $offer = Offer::factory()->create([
            'product_id' => $product->id,
            'seller_id' => Seller::factory()->create()->id,   // own seller: offers are unique per seller+platform+region
            'platform_id' => Platform::where('slug', $platform)->value('id'),
            'region_id' => Region::where('slug', $region)->value('id'),
            'price_cents' => $price,
        ]);
        ProductKey::factory()->count($keys)->for($offer)->create();

        return $offer;
    }
}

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
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class ProductShowTest extends TestCase
{
    use RefreshDatabase;

    private Platform $steam;

    private Region $global;

    protected function setUp(): void
    {
        parent::setUp();
        $this->steam = Platform::factory()->create(['slug' => 'steam', 'name' => 'Steam']);
        $this->global = Region::factory()->create(['slug' => 'global', 'name' => 'Global']);
    }

    public function test_returns_product_details_and_genres(): void
    {
        $product = Product::factory()->create([
            'slug' => 'elden-ring',
            'name' => 'ELDEN RING',
            'release_date' => '2022-02-25',
            'screenshots' => ['https://example.com/1.jpg'],
        ]);
        $product->genres()->attach([
            Genre::factory()->create(['slug' => 'rpg', 'name' => 'RPG'])->id,
            Genre::factory()->create(['slug' => 'action', 'name' => 'Action'])->id,
        ]);

        $this->getJson('/api/products/elden-ring')
            ->assertOk()
            ->assertJsonPath('data.name', 'ELDEN RING')
            ->assertJsonPath('data.type', 'game')
            ->assertJsonPath('data.release_date', '2022-02-25')
            ->assertJsonPath('data.screenshots', ['https://example.com/1.jpg'])
            ->assertJsonPath('data.genres', [['slug' => 'action', 'name' => 'Action'], ['slug' => 'rpg', 'name' => 'RPG']])
            ->assertJsonPath('data.parent', null);
    }

    public function test_lists_only_purchasable_offers_cheapest_first(): void
    {
        $product = Product::factory()->create(['retail_price_cents' => 4000]);
        $trusted = Seller::factory()->create(['name' => 'Trusted', 'rating' => 4.9]);
        $newbie = Seller::factory()->create(['name' => 'Newbie', 'rating' => 3.9]);

        $this->offer($product, $newbie, 2000, keys: 2);
        $this->offer($product, $trusted, 2000, keys: 1, region: Region::factory()->create());   // same price, better rating
        $this->offer($product, Seller::factory()->create(['name' => 'Pricey']), 3000, keys: 3);
        $this->offer($product, Seller::factory()->create(['name' => 'Sold out']), 1000, keys: 0);
        $reserved = $this->offer($product, Seller::factory()->create(['name' => 'Reserved']), 1500, keys: 0);
        ProductKey::factory()->for($reserved)->reservedUntil(now()->addMinutes(10))->create();
        $expired = $this->offer($product, Seller::factory()->create(['name' => 'Expired hold']), 2500, keys: 0);
        ProductKey::factory()->for($expired)->reservedUntil(now()->subMinute())->create();

        $response = $this->getJson("/api/products/{$product->slug}")->assertOk();

        $this->assertSame(
            ['Trusted', 'Newbie', 'Expired hold', 'Pricey'],
            array_column(array_column($response->json('data.offers'), 'seller'), 'name'),
        );
        $response->assertJsonPath('data.offers.1.stock', 2)
            ->assertJsonPath('data.offers.0.seller.rating', 4.9)
            ->assertJsonPath('data.offers.0.platform', ['slug' => 'steam', 'name' => 'Steam'])
            ->assertJsonPath('data.lowest_price_cents', 2000)
            ->assertJsonPath('data.discount_percent', 50)
            ->assertJsonPath('data.in_stock', true);
    }

    public function test_lowest_price_matches_the_store_listing(): void
    {
        $product = Product::factory()->create();
        $this->offer($product, Seller::factory()->create(), 1299);
        $this->offer($product, Seller::factory()->create(), 999);

        $listed = $this->getJson('/api/products')->json('data.0.lowest_price_cents');

        $this->assertSame(999, $listed);
        $this->getJson("/api/products/{$product->slug}")->assertJsonPath('data.lowest_price_cents', $listed);
    }

    public function test_out_of_stock_product(): void
    {
        $product = Product::factory()->create();
        $sold = $this->offer($product, Seller::factory()->create(), 999, keys: 0);
        ProductKey::factory()->for($sold)->sold()->create();

        $this->getJson("/api/products/{$product->slug}")
            ->assertOk()
            ->assertJsonPath('data.offers', [])
            ->assertJsonPath('data.lowest_price_cents', null)
            ->assertJsonPath('data.discount_percent', 0)
            ->assertJsonPath('data.in_stock', false);
    }

    public function test_links_dlcs_and_base_game(): void
    {
        $game = Product::factory()->create(['slug' => 'base-game', 'name' => 'Base Game']);
        $dlc = Product::factory()->create(['slug' => 'expansion', 'name' => 'Expansion', 'type' => ProductType::Dlc, 'parent_id' => $game->id]);
        $this->offer($dlc, Seller::factory()->create(), 499);

        $this->getJson('/api/products/base-game')
            ->assertJsonCount(1, 'data.dlcs')
            ->assertJsonPath('data.dlcs.0.name', 'Expansion')
            ->assertJsonPath('data.dlcs.0.lowest_price_cents', 499);

        $this->getJson('/api/products/expansion')
            ->assertJsonPath('data.parent.slug', 'base-game')
            ->assertJsonPath('data.parent.name', 'Base Game')
            ->assertJsonPath('data.dlcs', []);
    }

    public function test_unknown_product_is_a_plain_404(): void
    {
        $this->getJson('/api/products/no-such-game')
            ->assertNotFound()
            ->assertExactJson(['message' => 'Not found.']);
    }

    public function test_query_count_does_not_grow_with_offers(): void
    {
        $few = Product::factory()->create();
        $many = Product::factory()->create();
        $this->offer($few, Seller::factory()->create(), 999);
        foreach (range(1, 8) as $i) {
            $this->offer($many, Seller::factory()->create(), 999 + $i, region: Region::factory()->create());
        }

        $this->assertSame($this->queriesFor($few), $this->queriesFor($many));
    }

    private function queriesFor(Product $product): int
    {
        DB::flushQueryLog();
        DB::enableQueryLog();
        $this->getJson("/api/products/{$product->slug}")->assertOk();
        DB::disableQueryLog();

        return count(DB::getQueryLog());
    }

    private function offer(Product $product, Seller $seller, int $price, int $keys = 1, ?Region $region = null): Offer
    {
        $offer = Offer::factory()->create([
            'product_id' => $product->id,
            'seller_id' => $seller->id,
            'platform_id' => $this->steam->id,
            'region_id' => ($region ?? $this->global)->id,
            'price_cents' => $price,
        ]);
        ProductKey::factory()->count($keys)->for($offer)->create();

        return $offer;
    }
}

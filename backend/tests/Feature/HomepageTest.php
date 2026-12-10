<?php

namespace Tests\Feature;

use App\Enums\HomepageBlockType;
use App\Enums\ProductType;
use App\Models\Banner;
use App\Models\HomepageBlock;
use App\Models\Offer;
use App\Models\Platform;
use App\Models\Product;
use App\Models\ProductKey;
use App\Models\Region;
use App\Models\Seller;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class HomepageTest extends TestCase
{
    use RefreshDatabase;

    public function test_layout_lists_active_blocks_in_order_with_their_endpoints(): void
    {
        $deals = $this->block(HomepageBlockType::Deals, 'Top deals', position: 2, config: ['limit' => 8]);
        $banners = $this->block(HomepageBlockType::Banners, 'Featured', position: 1);
        $this->block(HomepageBlockType::NewReleases, 'New releases', position: 3, active: false);

        $this->getJson('/api/homepage')
            ->assertOk()
            ->assertExactJson(['data' => [
                ['id' => $banners->id, 'type' => 'banners', 'title' => 'Featured', 'endpoint' => '/api/blocks/banners'],
                ['id' => $deals->id, 'type' => 'deals', 'title' => 'Top deals', 'endpoint' => '/api/blocks/deals?limit=8'],
            ]]);
    }

    public function test_reordering_and_disabling_blocks_is_only_a_database_change(): void
    {
        $bestsellers = $this->block(HomepageBlockType::Bestsellers, 'Bestsellers', position: 1);
        $deals = $this->block(HomepageBlockType::Deals, 'Top deals', position: 2);
        $this->assertSame(['bestsellers', 'deals'], $this->layoutTypes());

        $bestsellers->update(['position' => 3]);
        $this->assertSame(['deals', 'bestsellers'], $this->layoutTypes());

        $deals->update(['is_active' => false]);
        $this->assertSame(['bestsellers'], $this->layoutTypes());
    }

    public function test_banners_are_active_ones_in_order(): void
    {
        foreach ([[2, true, 'Second'], [1, true, 'First'], [3, false, 'Hidden']] as [$position, $active, $title]) {
            Banner::create([
                'title' => $title, 'image_url' => 'https://example.com/a.jpg', 'link_url' => '/product/x',
                'position' => $position, 'is_active' => $active,
            ]);
        }

        $this->assertSame(['First', 'Second'], array_column($this->getJson('/api/blocks/banners')->json('data'), 'title'));
    }

    public function test_bestsellers_are_in_stock_products_most_sold_first(): void
    {
        $this->product('Hit', sales: 900);
        $this->product('Classic', sales: 500);
        $this->product('Sold out hit', sales: 5000, price: null);

        $this->assertSame(['Hit', 'Classic'], $this->names('/api/blocks/bestsellers'));
    }

    public function test_deals_are_biggest_discount_first(): void
    {
        $this->product('Small deal', retail: 2000, price: 1800);   // 10 %
        $this->product('Big deal', retail: 2000, price: 1000);     // 50 %
        $this->product('Full price', retail: 2000, price: 2000);   // not a deal

        $this->assertSame(['Big deal', 'Small deal'], $this->names('/api/blocks/deals'));
    }

    public function test_new_releases_are_released_games_and_dlcs_newest_first(): void
    {
        $this->product('Older game', released: '2023-05-01');
        $this->product('Newer DLC', released: '2025-11-20')->update(['type' => ProductType::Dlc]);
        $this->product('Gift card', released: '2025-12-01')->update(['type' => ProductType::GiftCard]);
        $this->product('Upcoming', released: now()->addMonth()->toDateString());
        $this->product('Undated', released: null);

        $this->assertSame(['Newer DLC', 'Older game'], $this->names('/api/blocks/new-releases'));
    }

    public function test_limit_is_respected_and_validated(): void
    {
        foreach (range(1, 5) as $i) {
            $this->product("Game {$i}");
        }

        $this->assertCount(3, $this->names('/api/blocks/bestsellers?limit=3'));
        $this->getJson('/api/blocks/deals?limit=0')->assertUnprocessable();
        $this->getJson('/api/blocks/new-releases?limit=25')->assertUnprocessable();
        $this->getJson('/api/blocks/bestsellers?limit=abc')->assertUnprocessable();
    }

    public function test_homepage_responses_may_be_cached_briefly(): void
    {
        $this->getJson('/api/homepage')->assertHeader('Cache-Control', 'max-age=60, public');
        $this->getJson('/api/blocks/bestsellers')->assertHeader('Cache-Control', 'max-age=60, public');
    }

    /** @param  array<string, mixed>  $config */
    private function block(HomepageBlockType $type, string $title, int $position, bool $active = true, array $config = []): HomepageBlock
    {
        return HomepageBlock::create([
            'type' => $type, 'title' => $title, 'position' => $position, 'is_active' => $active, 'config' => $config,
        ]);
    }

    /** @return list<string> */
    private function layoutTypes(): array
    {
        return array_column($this->getJson('/api/homepage')->json('data'), 'type');
    }

    /** @return list<string> */
    private function names(string $url): array
    {
        return array_column($this->getJson($url)->assertOk()->json('data'), 'name');
    }

    /** A product with one offer at $price (null = no keys, out of stock). */
    private function product(string $name, int $sales = 100, int $retail = 2000, ?int $price = 1500, ?string $released = '2024-01-01'): Product
    {
        $product = Product::factory()->create([
            'name' => $name, 'sales_count' => $sales, 'retail_price_cents' => $retail, 'release_date' => $released,
        ]);
        $offer = Offer::factory()->create([
            'product_id' => $product->id,
            'seller_id' => Seller::factory()->create()->id,
            'platform_id' => Platform::factory()->create()->id,
            'region_id' => Region::factory()->create()->id,
            'price_cents' => $price ?? 999,
        ]);
        if ($price !== null) {
            ProductKey::factory()->for($offer)->create();
        }

        return $product;
    }
}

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
use Tests\TestCase;

class ProductFacetsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        foreach (['steam', 'xbox'] as $slug) {
            Platform::factory()->create(['slug' => $slug]);
        }
        foreach (['global', 'europe'] as $slug) {
            Region::factory()->create(['slug' => $slug]);
        }
        $rpg = Genre::factory()->create(['slug' => 'rpg', 'name' => 'RPG']);
        $action = Genre::factory()->create(['slug' => 'action', 'name' => 'Action']);

        // Alpha: RPG game on Steam + Xbox. Beta: Action game on Steam.
        // Gamma: RPG DLC on Xbox (Europe), out of stock.
        $alpha = Product::factory()->create(['name' => 'Alpha Quest']);
        $alpha->genres()->attach($rpg);
        $this->offer($alpha, 'steam', 'global', 1000);
        $this->offer($alpha, 'xbox', 'global', 1500);

        $beta = Product::factory()->create(['name' => 'Beta Strike']);
        $beta->genres()->attach($action);
        $this->offer($beta, 'steam', 'global', 2000);

        $gamma = Product::factory()->create(['name' => 'Gamma Pack', 'type' => ProductType::Dlc]);
        $gamma->genres()->attach($rpg);
        $this->offer($gamma, 'xbox', 'europe', 500, keys: 0);
    }

    public function test_counts_without_filters(): void
    {
        $this->getJson('/api/products')
            ->assertOk()
            ->assertJsonPath('facets.platform', ['steam' => 2, 'xbox' => 2])
            ->assertJsonPath('facets.region', ['europe' => 1, 'global' => 2])
            ->assertJsonPath('facets.genre', ['action' => 1, 'rpg' => 2])
            ->assertJsonPath('facets.type', ['dlc' => 1, 'game' => 2]);
    }

    public function test_a_group_ignores_its_own_selection_but_others_apply_it(): void
    {
        $this->getJson('/api/products?platform=xbox')
            ->assertJsonPath('meta.total', 2)
            ->assertJsonPath('facets.platform', ['steam' => 2, 'xbox' => 2])   // unchanged
            ->assertJsonPath('facets.genre', ['rpg' => 2])                     // only Xbox products
            ->assertJsonPath('facets.type', ['dlc' => 1, 'game' => 1]);

        $this->getJson('/api/products?platform=xbox&genre=rpg&type=game')
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('facets.platform', ['steam' => 1, 'xbox' => 1])  // RPG games: Alpha only
            ->assertJsonPath('facets.type', ['dlc' => 1, 'game' => 1]);       // Xbox RPGs, any type
    }

    public function test_region_and_platform_counts_combine_on_the_same_offer(): void
    {
        // Europe offers exist only on Xbox (Gamma).
        $this->getJson('/api/products?region=europe')
            ->assertJsonPath('facets.platform', ['xbox' => 1]);
    }

    public function test_counts_respect_search_and_price(): void
    {
        $this->getJson('/api/products?q=alpha')
            ->assertJsonPath('facets.genre', ['rpg' => 1])
            ->assertJsonPath('facets.type', ['game' => 1]);

        // Price filters drop out-of-stock Gamma and expensive Beta.
        $this->getJson('/api/products?price_max=15')
            ->assertJsonPath('facets.type', ['game' => 1])
            ->assertJsonPath('facets.genre', ['rpg' => 1]);
    }

    public function test_empty_groups_are_json_objects(): void
    {
        $response = $this->getJson('/api/products?q=nothing+like+this');

        $this->assertStringContainsString('"genre":{}', $response->getContent());
    }

    public function test_filters_endpoint_lists_options_and_price_range(): void
    {
        $this->getJson('/api/filters')
            ->assertOk()
            ->assertJsonPath('platforms.0.slug', 'steam')
            ->assertJsonPath('genres', [['slug' => 'action', 'name' => 'Action'], ['slug' => 'rpg', 'name' => 'RPG']])
            ->assertJsonPath('types.1', ['value' => 'dlc', 'label' => 'DLC'])
            ->assertJsonPath('price', ['min_cents' => 1000, 'max_cents' => 2000]); // in-stock only
    }

    private function offer(Product $product, string $platform, string $region, int $price, int $keys = 1): void
    {
        $offer = Offer::factory()->create([
            'product_id' => $product->id,
            'seller_id' => Seller::factory()->create()->id,
            'platform_id' => Platform::where('slug', $platform)->value('id'),
            'region_id' => Region::where('slug', $region)->value('id'),
            'price_cents' => $price,
        ]);
        ProductKey::factory()->count($keys)->for($offer)->create();
    }
}

<?php

namespace Tests\Feature;

use App\Http\Controllers\Api\SearchController;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Search runs against the real seeded catalog (Steam names with ™, apostrophes,
 * colons), so these tests prove it works on the data users actually search.
 */
class SearchTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed();
    }

    public function test_typos_and_partial_names_find_the_right_products(): void
    {
        $firstResult = [
            'elden rnig' => 'ELDEN RING',           // typo
            'baldurs gate' => "Baldur's Gate 3",    // missing apostrophe
            'hell' => 'HELLDIVERS™ 2',              // partial name
            'cyberpnuk' => 'Cyberpunk 2077',        // swapped letters
            'red dead' => 'Red Dead Redemption 2',  // partial words
            'STARDEW' => 'Stardew Valley',          // case
        ];

        foreach ($firstResult as $q => $expected) {
            $this->assertSame($expected, $this->names($q)[0] ?? null, "search for '{$q}'");
        }
    }

    public function test_search_does_not_return_unrelated_products(): void
    {
        $names = $this->names('witcher');

        $this->assertCount(2, $names);
        foreach ($names as $name) {
            $this->assertStringContainsString('Witcher', $name);
        }
    }

    public function test_did_you_mean_when_nothing_matches(): void
    {
        $this->getJson('/api/products?q=eldn rng')
            ->assertOk()
            ->assertJsonPath('meta.total', 0)
            ->assertJsonPath('suggestion', 'ELDEN RING');

        $this->getJson('/api/products?q=qwxzqwxz')
            ->assertJsonPath('meta.total', 0)
            ->assertJsonPath('suggestion', null);

        // No suggestion when there are results, and no key at all without a search.
        $this->getJson('/api/products?q=elden ring')->assertJsonPath('suggestion', null);
        $this->getJson('/api/products')->assertJsonMissingPath('suggestion');
    }

    public function test_search_combines_with_filters_and_sorts(): void
    {
        $dlcs = $this->names('elden ring', 'type=dlc');
        $this->assertNotEmpty($dlcs);
        $this->assertNotContains('ELDEN RING', $dlcs);

        $byName = $this->names('elden ring', 'sort=name');
        $sorted = $byName;
        natcasesort($sorted);
        $this->assertSame(array_values($sorted), $byName);
    }

    public function test_like_wildcards_are_treated_as_text(): void
    {
        $this->getJson('/api/products?q=%25%25')->assertOk()->assertJsonPath('meta.total', 0);
        $this->getJson('/api/products?q=__')->assertOk()->assertJsonPath('meta.total', 0);
    }

    public function test_suggest_returns_a_few_best_matches(): void
    {
        $response = $this->getJson('/api/search/suggest?q=elden')->assertOk();

        $this->assertLessThanOrEqual(SearchController::SUGGESTION_LIMIT, count($response->json('data')));
        $response->assertJsonPath('data.0.name', 'ELDEN RING')
            ->assertJsonStructure(['data' => [['slug', 'name', 'type', 'cover_image_url', 'lowest_price_cents']]]);

        $this->assertCount(SearchController::SUGGESTION_LIMIT, $this->getJson('/api/search/suggest?q=the')->json('data'));
    }

    public function test_search_term_length_is_validated(): void
    {
        $this->getJson('/api/products?q=a')->assertUnprocessable();
        $this->getJson('/api/products?q='.str_repeat('a', 101))->assertUnprocessable();
        $this->getJson('/api/search/suggest')->assertUnprocessable();
        $this->getJson('/api/search/suggest?q=a')->assertUnprocessable();
    }

    /** @return list<string> */
    private function names(string $q, string $extraQuery = ''): array
    {
        $response = $this->getJson('/api/products?q='.urlencode($q).($extraQuery ? "&{$extraQuery}" : ''))->assertOk();

        return array_column($response->json('data'), 'name');
    }
}

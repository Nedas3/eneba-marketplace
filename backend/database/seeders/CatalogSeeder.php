<?php

namespace Database\Seeders;

use App\Console\Commands\FetchSteamCatalog;
use App\Enums\ProductType;
use App\Models\Genre;
use App\Models\Platform;
use App\Models\Product;
use App\Models\Region;
use App\Models\Seller;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * Seeds the marketplace catalog:
 *  - products from the committed fixtures (Steam data + hand-written gift cards/subscriptions)
 *  - platforms, regions, genres
 *  - simulated sellers, offers and encrypted keys
 *
 * Offers are generated with a fixed random seed (mt_srand), so every run
 * produces the same catalog. No Faker: it is a dev dependency and this seeder
 * also runs in production.
 *
 * Simulated on purpose (documented in the README): sellers, offer prices, stock,
 * and console (Xbox/PlayStation) availability of Steam games.
 */
class CatalogSeeder extends Seeder
{
    private const PLATFORMS = [
        'steam' => 'Steam',
        'xbox' => 'Xbox',
        'playstation' => 'PlayStation',
        'nintendo' => 'Nintendo',
        'ea-app' => 'EA app',
    ];

    private const REGIONS = [
        'global' => 'Global',
        'europe' => 'Europe',
        'north-america' => 'North America',
    ];

    /** Fictional sellers: [name, rating, completed sales]. */
    private const SELLERS = [
        ['PixelVault', 4.95, 48210],
        ['KeyForge Store', 4.88, 31877],
        ['NordicKeys', 4.91, 22403],
        ['GameHaven', 4.72, 15120],
        ['LootLane', 4.64, 9874],
        ['CodeCrate', 4.83, 27391],
        ['Respawn Deals', 4.41, 3820],
        ['BalticGames', 4.77, 12056],
        ['StarKey Market', 4.58, 6230],
        ['Questline', 4.97, 41102],
    ];

    /** @var array<string, int> slug → id */
    private array $platformIds = [];

    /** @var array<string, int> slug → id */
    private array $regionIds = [];

    public function run(): void
    {
        mt_srand(2027);

        DB::transaction(function () {
            $this->seedLookups();
            $products = $this->seedProducts();
            $sellerIds = $this->seedSellers();
            $this->seedOffersAndKeys($products, $sellerIds);
        });
    }

    private function seedLookups(): void
    {
        foreach (self::PLATFORMS as $slug => $name) {
            $this->platformIds[$slug] = Platform::create(['slug' => $slug, 'name' => $name])->id;
        }
        foreach (self::REGIONS as $slug => $name) {
            $this->regionIds[$slug] = Region::create(['slug' => $slug, 'name' => $name])->id;
        }
    }

    /**
     * @return list<array{product: Product, platform: string|null}>
     */
    private function seedProducts(): array
    {
        $steam = $this->readFixture(FetchSteamCatalog::FIXTURE_PATH);
        $extra = $this->readFixture('data/extra-products.json');

        $genreIds = [];
        $seeded = [];
        $idsBySteamApp = [];

        foreach ($steam['products'] as $row) {
            $product = Product::create([
                'steam_app_id' => $row['steam_app_id'],
                'slug' => $row['slug'],
                'name' => $row['name'],
                'type' => $row['type'],
                'short_description' => $row['short_description'] ?: null,
                'description' => $row['description'] ?: null,
                'cover_image_url' => $row['cover_image_url'],
                'screenshots' => $row['screenshots'],
                'developer' => $row['developer'],
                'publisher' => $row['publisher'],
                'release_date' => $row['release_date'],
                'retail_price_cents' => $row['retail_price_cents'],
                'metacritic' => $row['metacritic'],
                'sales_count' => $this->salesCount($row['popularity']),
            ]);

            $productGenreIds = [];
            foreach ($row['genres'] as $name) {
                $genreIds[$name] ??= Genre::create(['slug' => Str::slug($name), 'name' => $name])->id;
                $productGenreIds[] = $genreIds[$name];
            }
            $product->genres()->attach($productGenreIds);

            $idsBySteamApp[$row['steam_app_id']] = $product->id;
            $seeded[] = ['product' => $product, 'platform' => null, 'parent_app' => $row['parent_steam_app_id']];
        }

        // Link DLCs to their base game when the base game is in the catalog.
        foreach ($seeded as $entry) {
            if ($entry['parent_app'] !== null && isset($idsBySteamApp[$entry['parent_app']])) {
                $entry['product']->update(['parent_id' => $idsBySteamApp[$entry['parent_app']]]);
            }
        }

        foreach ($extra['products'] as $row) {
            $product = Product::create([
                'slug' => $row['slug'],
                'name' => $row['name'],
                'type' => $row['type'],
                'short_description' => $row['short_description'],
                'retail_price_cents' => $row['retail_price_cents'],
                'sales_count' => $this->salesCount($row['popularity']),
                'release_date' => null,
            ]);
            $seeded[] = ['product' => $product, 'platform' => $row['platform'], 'parent_app' => null];
        }

        return array_map(fn (array $e) => ['product' => $e['product'], 'platform' => $e['platform']], $seeded);
    }

    /** @return list<int> */
    private function seedSellers(): array
    {
        return array_map(fn (array $s) => Seller::create([
            'slug' => Str::slug($s[0]),
            'name' => $s[0],
            'rating' => $s[1],
            'completed_sales' => $s[2],
        ])->id, self::SELLERS);
    }

    /**
     * @param  list<array{product: Product, platform: string|null}>  $products
     * @param  list<int>  $sellerIds
     */
    private function seedOffersAndKeys(array $products, array $sellerIds): void
    {
        $now = now();
        $keyRows = [];

        foreach ($products as ['product' => $product, 'platform' => $fixedPlatform]) {
            $soldOut = mt_rand(1, 100) <= 4;            // a few products are fully out of stock
            $sellers = $this->shuffled($sellerIds);

            foreach ($this->variantsFor($product, $fixedPlatform) as $index => [$platform, $region]) {
                // The main variant always has 2 sellers, so every product page has offers to compare.
                foreach (array_splice($sellers, 0, $index === 0 ? 2 : mt_rand(1, 2)) as $sellerId) {
                    $offerId = DB::table('offers')->insertGetId([
                        'product_id' => $product->id,
                        'seller_id' => $sellerId,
                        'platform_id' => $this->platformIds[$platform],
                        'region_id' => $this->regionIds[$region],
                        'price_cents' => $this->offerPrice($product, $region),
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);

                    $keys = $soldOut || mt_rand(1, 100) <= 10 ? 0 : mt_rand(1, 12);
                    for ($i = 0; $i < $keys; $i++) {
                        $keyRows[] = [
                            'offer_id' => $offerId,
                            'code' => Crypt::encryptString($this->keyCode()),
                            'created_at' => $now,
                            'updated_at' => $now,
                        ];
                    }
                }
            }
        }

        foreach (array_chunk($keyRows, 1000) as $chunk) {
            DB::table('product_keys')->insert($chunk);
        }
    }

    /**
     * Which platform/region combinations a product is sold in.
     *
     * @return list<array{0: string, 1: string}>
     */
    private function variantsFor(Product $product, ?string $fixedPlatform): array
    {
        if ($fixedPlatform !== null) {              // gift cards and subscriptions
            return [[$fixedPlatform, 'europe'], [$fixedPlatform, 'global']];
        }

        $variants = [['steam', 'global']];
        if (mt_rand(1, 100) <= 50) {
            $variants[] = ['steam', 'europe'];
        }
        if ($product->type === ProductType::Game) {
            if (mt_rand(1, 100) <= 35) {
                $variants[] = ['xbox', mt_rand(0, 1) ? 'global' : 'north-america'];
            }
            if (mt_rand(1, 100) <= 30) {
                $variants[] = ['playstation', 'europe'];
            }
        }

        return $variants;
    }

    /** Marketplace price: 45–100% of retail, slightly cheaper for regional keys, ending in 9. */
    private function offerPrice(Product $product, string $region): int
    {
        $factor = mt_rand(45, 100) / 100 - ($region === 'global' ? 0 : 0.03);
        $cents = (int) round($product->retail_price_cents * max($factor, 0.3));

        return max(99, intdiv($cents, 10) * 10 + 9);
    }

    /** Popularity (Steam owner estimate) → a plausible marketplace sales count. */
    private function salesCount(int $popularity): int
    {
        return intdiv($popularity, 10_000) + mt_rand(0, 50);
    }

    /** Fake key in the usual XXXXX-XXXXX-XXXXX format. */
    private function keyCode(): string
    {
        $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

        return implode('-', array_map(
            fn () => implode('', array_map(fn () => $alphabet[random_int(0, strlen($alphabet) - 1)], range(1, 5))),
            range(1, 3),
        ));
    }

    /**
     * @param  list<int>  $items
     * @return list<int>
     */
    private function shuffled(array $items): array
    {
        // Fisher–Yates with mt_rand so the result follows the fixed seed.
        for ($i = count($items) - 1; $i > 0; $i--) {
            $j = mt_rand(0, $i);
            [$items[$i], $items[$j]] = [$items[$j], $items[$i]];
        }

        return $items;
    }

    /** @return array<string, mixed> */
    private function readFixture(string $relativePath): array
    {
        $path = database_path($relativePath);
        if (! is_file($path)) {
            throw new RuntimeException("Missing catalog fixture {$path}. Run: php artisan catalog:fetch-steam");
        }

        return json_decode((string) file_get_contents($path), true, flags: JSON_THROW_ON_ERROR);
    }
}

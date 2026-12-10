<?php

namespace Database\Seeders;

use App\Console\Commands\FetchSteamCatalog;
use App\Enums\ProductType;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Random\Engine\Mt19937;
use Random\Randomizer;
use RuntimeException;

/**
 * Seeds the marketplace catalog:
 *  - products from the committed fixtures (Steam data + hand-written gift cards/subscriptions)
 *  - platforms, regions, genres
 *  - simulated sellers, offers and encrypted keys
 *
 * Bulk inserts (one query per table, ~20 queries in total): the production
 * database is remote, and one query per row took minutes, longer than Render
 * waits for the app to start.
 *
 * Offers are generated from a fixed random seed with the seeder's own
 * generator, so every run produces the same catalog. (Not the global
 * mt_rand: anything else in the process can reseed it, e.g. Faker reseeds it
 * when its generator is garbage-collected. Same numbers as mt_srand(2027).)
 * No Faker: it is a dev dependency and this seeder
 * also runs in production.
 *
 * Simulated on purpose (documented in the README): sellers, offer prices, stock,
 * and console (Xbox/PlayStation) availability of Steam games.
 */
class CatalogSeeder extends Seeder
{
    private const RANDOM_SEED = 2027;

    private Randomizer $random;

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

    /** Rows per INSERT; keeps each query well under Postgres' 65k parameter limit. */
    private const CHUNK = 500;

    public function run(): void
    {
        $this->random = new Randomizer(new Mt19937(self::RANDOM_SEED));

        $steam = $this->readFixture(FetchSteamCatalog::FIXTURE_PATH)['products'];
        $extra = $this->readFixture('data/extra-products.json')['products'];

        $platformIds = $this->insertLookup('platforms', self::PLATFORMS);
        $regionIds = $this->insertLookup('regions', self::REGIONS);

        $genreNames = array_values(array_unique(array_merge(...array_column($steam, 'genres'))));
        $genreIds = $this->insertLookup('genres', array_combine(array_map(Str::slug(...), $genreNames), $genreNames));

        $productIds = $this->insertProducts($steam, $extra);
        $this->insertGenreLinks($steam, $productIds, $genreIds);
        $this->linkDlcsToBaseGames($steam);

        $sellerIds = $this->insertSellers();

        // Which products get offers, and on which fixed platform (gift cards/subscriptions).
        $catalog = [];
        foreach ($steam as $row) {
            $catalog[] = ['id' => $productIds[$row['slug']], 'type' => $row['type'], 'retail' => $row['retail_price_cents'], 'platform' => null];
        }
        foreach ($extra as $row) {
            $catalog[] = ['id' => $productIds[$row['slug']], 'type' => $row['type'], 'retail' => $row['retail_price_cents'], 'platform' => $row['platform']];
        }

        $this->insertOffersAndKeys($catalog, $sellerIds, $platformIds, $regionIds);
    }

    /**
     * @param  array<string, string>  $slugToName
     * @return array<string, int> slug → id
     */
    private function insertLookup(string $table, array $slugToName): array
    {
        $rows = [];
        foreach ($slugToName as $slug => $name) {
            $rows[] = ['slug' => $slug, 'name' => $name];
        }
        DB::table($table)->insert($rows);

        return DB::table($table)->pluck('id', 'slug')->all();
    }

    /**
     * @return array<string, int> slug → id
     */
    private function insertProducts(array $steam, array $extra): array
    {
        $now = now();
        $rows = [];

        foreach ($steam as $row) {
            $rows[] = [
                'steam_app_id' => $row['steam_app_id'],
                'slug' => $row['slug'],
                'name' => $row['name'],
                'type' => $row['type'],
                'short_description' => $row['short_description'] ?: null,
                'description' => $row['description'] ?: null,
                'cover_image_url' => $row['cover_image_url'],
                'screenshots' => json_encode($row['screenshots']),
                'developer' => $row['developer'],
                'publisher' => $row['publisher'],
                'release_date' => $row['release_date'],
                'retail_price_cents' => $row['retail_price_cents'],
                'metacritic' => $row['metacritic'],
                'sales_count' => $this->salesCount($row['popularity']),
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        foreach ($extra as $row) {
            $rows[] = [
                'steam_app_id' => null,
                'slug' => $row['slug'],
                'name' => $row['name'],
                'type' => $row['type'],
                'short_description' => $row['short_description'],
                'description' => null,
                'cover_image_url' => null,
                'screenshots' => null,
                'developer' => null,
                'publisher' => null,
                'release_date' => null,
                'retail_price_cents' => $row['retail_price_cents'],
                'metacritic' => null,
                'sales_count' => $this->salesCount($row['popularity']),
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        foreach (array_chunk($rows, self::CHUNK) as $chunk) {
            DB::table('products')->insert($chunk);
        }

        return DB::table('products')->pluck('id', 'slug')->all();
    }

    /**
     * @param  array<string, int>  $productIds
     * @param  array<string, int>  $genreIds
     */
    private function insertGenreLinks(array $steam, array $productIds, array $genreIds): void
    {
        $links = [];
        foreach ($steam as $row) {
            foreach ($row['genres'] as $name) {
                $links[] = ['genre_id' => $genreIds[Str::slug($name)], 'product_id' => $productIds[$row['slug']]];
            }
        }

        foreach (array_chunk($links, self::CHUNK) as $chunk) {
            DB::table('genre_product')->insert($chunk);
        }
    }

    /** One UPDATE that sets parent_id for every DLC whose base game is in the catalog. */
    private function linkDlcsToBaseGames(array $steam): void
    {
        $pairs = array_values(array_filter(array_map(
            fn (array $row) => $row['parent_steam_app_id'] ? [$row['steam_app_id'], $row['parent_steam_app_id']] : null,
            $steam,
        )));
        if ($pairs === []) {
            return;
        }

        $values = implode(', ', array_fill(0, count($pairs), '(?::int, ?::int)'));
        DB::update(
            "update products as dlc set parent_id = base.id
             from (values {$values}) as pair(dlc_app, base_app)
             join products as base on base.steam_app_id = pair.base_app
             where dlc.steam_app_id = pair.dlc_app",
            array_merge(...$pairs),
        );
    }

    /** @return list<int> */
    private function insertSellers(): array
    {
        $now = now();
        DB::table('sellers')->insert(array_map(fn (array $s) => [
            'slug' => Str::slug($s[0]),
            'name' => $s[0],
            'rating' => $s[1],
            'completed_sales' => $s[2],
            'created_at' => $now,
            'updated_at' => $now,
        ], self::SELLERS));

        return DB::table('sellers')->orderBy('id')->pluck('id')->all();
    }

    /**
     * @param  list<array{id: int, type: string, retail: int, platform: string|null}>  $catalog
     * @param  list<int>  $sellerIds
     * @param  array<string, int>  $platformIds
     * @param  array<string, int>  $regionIds
     */
    private function insertOffersAndKeys(array $catalog, array $sellerIds, array $platformIds, array $regionIds): void
    {
        $now = now();
        $offers = [];
        $keyCounts = [];   // offer identity → number of keys

        foreach ($catalog as $product) {
            $soldOut = $this->random->getInt(1, 100) <= 4;            // a few products are fully out of stock
            $sellers = $this->shuffled($sellerIds);

            foreach ($this->variantsFor($product['type'], $product['platform']) as $index => [$platform, $region]) {
                // The main variant always has 2 sellers, so every product page has offers to compare.
                foreach (array_splice($sellers, 0, $index === 0 ? 2 : $this->random->getInt(1, 2)) as $sellerId) {
                    $offer = [
                        'product_id' => $product['id'],
                        'seller_id' => $sellerId,
                        'platform_id' => $platformIds[$platform],
                        'region_id' => $regionIds[$region],
                        'price_cents' => $this->offerPrice($product['retail'], $region),
                        'created_at' => $now,
                        'updated_at' => $now,
                    ];
                    $offers[] = $offer;
                    $keyCounts[$this->offerIdentity($offer)] = $soldOut || $this->random->getInt(1, 100) <= 10 ? 0 : $this->random->getInt(1, 12);
                }
            }
        }

        foreach (array_chunk($offers, self::CHUNK) as $chunk) {
            DB::table('offers')->insert($chunk);
        }

        // Offers are unique per product+seller+platform+region; use that to find their ids.
        $keys = [];
        foreach (DB::table('offers')->get(['id', 'product_id', 'seller_id', 'platform_id', 'region_id']) as $offer) {
            for ($i = 0; $i < $keyCounts[$this->offerIdentity((array) $offer)]; $i++) {
                $keys[] = [
                    'offer_id' => $offer->id,
                    'code' => Crypt::encryptString($this->keyCode()),
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
            }
        }

        foreach (array_chunk($keys, self::CHUNK) as $chunk) {
            DB::table('product_keys')->insert($chunk);
        }
    }

    private function offerIdentity(array $offer): string
    {
        return implode(':', [$offer['product_id'], $offer['seller_id'], $offer['platform_id'], $offer['region_id']]);
    }

    /**
     * Which platform/region combinations a product is sold in.
     *
     * @return list<array{0: string, 1: string}>
     */
    private function variantsFor(string $type, ?string $fixedPlatform): array
    {
        if ($fixedPlatform !== null) {              // gift cards and subscriptions
            return [[$fixedPlatform, 'europe'], [$fixedPlatform, 'global']];
        }

        $variants = [['steam', 'global']];
        if ($this->random->getInt(1, 100) <= 50) {
            $variants[] = ['steam', 'europe'];
        }
        if ($type === ProductType::Game->value) {
            if ($this->random->getInt(1, 100) <= 35) {
                $variants[] = ['xbox', $this->random->getInt(0, 1) ? 'global' : 'north-america'];
            }
            if ($this->random->getInt(1, 100) <= 30) {
                $variants[] = ['playstation', 'europe'];
            }
        }

        return $variants;
    }

    /** Marketplace price: 45–100% of retail, slightly cheaper for regional keys, ending in 9. */
    private function offerPrice(int $retailCents, string $region): int
    {
        $factor = $this->random->getInt(45, 100) / 100 - ($region === 'global' ? 0 : 0.03);
        $cents = (int) round($retailCents * max($factor, 0.3));

        return max(99, intdiv($cents, 10) * 10 + 9);
    }

    /** Popularity (Steam owner estimate) → a plausible marketplace sales count. */
    private function salesCount(int $popularity): int
    {
        return intdiv($popularity, 10_000) + $this->random->getInt(0, 50);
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
        // Fisher–Yates with the seeded generator so the result follows the fixed seed.
        for ($i = count($items) - 1; $i > 0; $i--) {
            $j = $this->random->getInt(0, $i);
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

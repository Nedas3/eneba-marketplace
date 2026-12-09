<?php

namespace App\Console\Commands;

use Carbon\CarbonImmutable;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Throwable;

/**
 * Builds the product catalog fixture (database/data/steam-catalog.json) from
 * Steam's public store data. Run once by a developer; the JSON is committed and
 * the seeders read it, so seeding never depends on Steam being reachable.
 *
 * Sources (no API key needed):
 *  - SteamSpy "all" list: the ~1000 most-owned Steam apps, with owner estimates (popularity).
 *  - Steam appdetails: name, description, genres, images, release date, EUR price, DLC list.
 */
#[Signature('catalog:fetch-steam
    {--games=200 : Number of paid games to collect}
    {--dlc=30 : Number of DLCs to collect from the most popular games}
    {--delay=1500 : Milliseconds to wait between Steam requests (rate limit)}')]
#[Description('Fetch the product catalog fixture from Steam (developer tool)')]
class FetchSteamCatalog extends Command
{
    public const FIXTURE_PATH = 'data/steam-catalog.json';

    /** Steam "genres" that are not really genres. */
    private const IGNORED_GENRES = ['Free To Play', 'Free to Play', 'Early Access'];

    /** Steam content descriptor ids for adult sexual content; such apps are skipped. */
    private const ADULT_DESCRIPTORS = [3, 4];

    public function handle(): int
    {
        $wantedGames = (int) $this->option('games');
        $wantedDlc = (int) $this->option('dlc');

        $this->info('Fetching popularity list from SteamSpy…');
        $candidates = $this->popularPaidApps();
        $this->info(count($candidates).' paid candidates.');

        $games = [];
        $slugs = [];

        foreach ($candidates as $candidate) {
            if (count($games) >= $wantedGames) {
                break;
            }

            $details = $this->appDetails($candidate['appid']);
            if ($details === null || $details['type'] !== 'game' || ! $this->isSellable($details)) {
                continue;
            }

            $games[] = $this->normalize($details, $candidate['owners'], $slugs);
            if (count($games) % 20 === 0) {
                $this->line('  games: '.count($games));
            }
        }

        $this->info('Fetching DLCs…');
        $dlcs = $this->fetchDlcs($games, $wantedDlc, $slugs);

        $fixture = [
            'source' => 'Steam store (store.steampowered.com) + SteamSpy (steamspy.com)',
            'fetched_at' => now()->toIso8601String(),
            'currency' => 'EUR',
            'products' => [...$games, ...$dlcs],
        ];

        $path = database_path(self::FIXTURE_PATH);
        if (! is_dir(dirname($path))) {
            mkdir(dirname($path), 0755, true);
        }
        file_put_contents($path, json_encode($fixture, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)."\n");

        $this->info(sprintf('Wrote %d games and %d DLCs to %s', count($games), count($dlcs), $path));

        return self::SUCCESS;
    }

    /**
     * @return list<array{appid: int, owners: int}> most-owned first
     */
    private function popularPaidApps(): array
    {
        $apps = Http::timeout(120)->retry(3, 5000)
            ->get('https://steamspy.com/api.php', ['request' => 'all', 'page' => 0])
            ->throw()
            ->json();

        return collect($apps)
            ->filter(fn (array $app) => (int) ($app['initialprice'] ?? 0) > 0)
            ->map(fn (array $app) => [
                'appid' => (int) $app['appid'],
                'owners' => $this->ownersLowerBound($app['owners'] ?? ''),
            ])
            ->sortByDesc('owners')
            ->values()
            ->all();
    }

    /** SteamSpy gives owners as a range like "20,000,000 .. 50,000,000". */
    private function ownersLowerBound(string $owners): int
    {
        return (int) str_replace(',', '', trim(explode('..', $owners)[0]));
    }

    /** @return array<string, mixed>|null */
    private function appDetails(int $appId): ?array
    {
        for ($attempt = 1; $attempt <= 3; $attempt++) {
            usleep((int) $this->option('delay') * 1000);

            try {
                $response = Http::timeout(30)->get('https://store.steampowered.com/api/appdetails', [
                    'appids' => $appId,
                    'cc' => 'de',       // German store → EUR prices
                    'l' => 'english',
                ]);
            } catch (Throwable $e) {
                $this->warn("  app {$appId}: {$e->getMessage()}");

                continue;
            }

            if (in_array($response->status(), [403, 429], true)) {
                $this->warn("  rate limited by Steam, waiting 60s (attempt {$attempt})");
                sleep(60);

                continue;
            }

            $entry = $response->json((string) $appId);

            return ($entry['success'] ?? false) ? $entry['data'] : null;
        }

        return null;
    }

    /** Paid, released, priced, not adult-only, not a retired edition. */
    private function isSellable(array $details): bool
    {
        if (str_contains($details['name'] ?? '', '(Retired)')) {
            return false;
        }
        if (($details['is_free'] ?? false) || empty($details['price_overview']['initial'])) {
            return false;
        }
        if ($details['release_date']['coming_soon'] ?? false) {
            return false;
        }

        $descriptors = $details['content_descriptors']['ids'] ?? [];

        return array_intersect($descriptors, self::ADULT_DESCRIPTORS) === [];
    }

    /**
     * @param  list<array<string, mixed>>  $games
     * @param  array<string, true>  $slugs
     * @return list<array<string, mixed>>
     */
    private function fetchDlcs(array $games, int $wanted, array &$slugs): array
    {
        $dlcs = [];

        foreach ($games as $game) {
            if (count($dlcs) >= $wanted) {
                break;
            }

            // At most two DLCs per game so one franchise doesn't dominate.
            foreach (array_slice($game['dlc_app_ids'], 0, 2) as $dlcId) {
                $details = $this->appDetails($dlcId);
                if ($details === null || $details['type'] !== 'dlc' || ! $this->isSellable($details)) {
                    continue;
                }

                $dlcs[] = $this->normalize($details, intdiv($game['popularity'], 20), $slugs);
                if (count($dlcs) >= $wanted) {
                    break;
                }
            }
        }

        return $dlcs;
    }

    /**
     * Keep only what the marketplace needs, in a stable shape.
     *
     * @param  array<string, true>  $slugs  slugs used so far (kept unique)
     * @return array<string, mixed>
     */
    private function normalize(array $d, int $popularity, array &$slugs): array
    {
        $slug = Str::slug($d['name']);
        if ($slug === '' || isset($slugs[$slug])) {
            $slug = trim($slug.'-'.$d['steam_appid'], '-');
        }
        $slugs[$slug] = true;

        return [
            'steam_app_id' => (int) $d['steam_appid'],
            'type' => $d['type'],
            'name' => trim($d['name']),
            'slug' => $slug,
            'short_description' => $this->plainText($d['short_description'] ?? '', 500),
            'description' => $this->plainText($d['about_the_game'] ?? '', 2000),
            'cover_image_url' => $d['header_image'] ?? null,
            'screenshots' => array_slice(array_column($d['screenshots'] ?? [], 'path_full'), 0, 5),
            'genres' => array_values(array_diff(array_column($d['genres'] ?? [], 'description'), self::IGNORED_GENRES)),
            'developer' => $d['developers'][0] ?? null,
            'publisher' => $d['publishers'][0] ?? null,
            'release_date' => $this->parseReleaseDate($d['release_date']['date'] ?? ''),
            'retail_price_cents' => (int) $d['price_overview']['initial'],
            'metacritic' => $d['metacritic']['score'] ?? null,
            'popularity' => $popularity,
            'parent_steam_app_id' => isset($d['fullgame']['appid']) ? (int) $d['fullgame']['appid'] : null,
            'dlc_app_ids' => array_map('intval', $d['dlc'] ?? []),
        ];
    }

    /** Steam HTML → plain text with paragraph breaks, limited in length. */
    private function plainText(string $html, int $limit): string
    {
        $text = preg_replace('/<(br|\/p|\/li|\/h[1-6])\s*\/?>/i', "\n", $html);
        $text = html_entity_decode(strip_tags((string) $text), ENT_QUOTES | ENT_HTML5);
        $text = preg_replace("/[ \t]+/", ' ', $text);
        $text = trim((string) preg_replace("/\s*\n\s*/", "\n", (string) $text));

        return Str::limit($text, $limit, '…', preserveWords: true);
    }

    /** Steam dates come as "24 Feb, 2022" or "Feb 24, 2022"; anything else → null. */
    private function parseReleaseDate(string $date): ?string
    {
        foreach (['j M, Y', 'M j, Y', 'j M Y'] as $format) {
            try {
                $parsed = CarbonImmutable::createFromFormat($format, trim($date));
                if ($parsed !== false) {
                    return $parsed->toDateString();
                }
            } catch (Throwable) {
                // try the next format
            }
        }

        return null;
    }
}

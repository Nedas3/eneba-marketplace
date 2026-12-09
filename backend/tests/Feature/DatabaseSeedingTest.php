<?php

namespace Tests\Feature;

use App\Models\Banner;
use App\Models\HomepageBlock;
use App\Models\Offer;
use App\Models\Product;
use App\Models\ProductKey;
use App\Models\User;
use Database\Seeders\DemoUserSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class DatabaseSeedingTest extends TestCase
{
    use RefreshDatabase;

    public function test_seed_if_empty_builds_the_full_catalog_once(): void
    {
        $this->artisan('app:seed-if-empty')->assertSuccessful();

        $fixture = fn (string $path) => json_decode(file_get_contents(database_path($path)), true);
        $expectedProducts = count($fixture('data/steam-catalog.json')['products'])
            + count($fixture('data/extra-products.json')['products']);

        $this->assertSame($expectedProducts, Product::count());
        $this->assertSame(4, HomepageBlock::count());
        $this->assertSame(3, Banner::count());

        // Every product has at least two offers to compare.
        $this->assertSame(0, Product::query()->has('offers', '<', 2)->count());

        // Keys are real, decryptable codes in the expected format.
        $this->assertGreaterThan(0, ProductKey::count());
        $this->assertMatchesRegularExpression('/^[A-Z0-9]{5}-[A-Z0-9]{5}-[A-Z0-9]{5}$/', ProductKey::first()->code);

        // Demo account works with the published credentials.
        $demo = User::where('email', DemoUserSeeder::EMAIL)->firstOrFail();
        $this->assertTrue(Hash::check(DemoUserSeeder::PASSWORD, $demo->password));

        // Running again (container restart) does not duplicate anything.
        $offers = Offer::count();
        $this->artisan('app:seed-if-empty')->expectsOutputToContain('skipping')->assertSuccessful();
        $this->assertSame($expectedProducts, Product::count());
        $this->assertSame($offers, Offer::count());
    }

    public function test_seeding_is_deterministic(): void
    {
        $this->seed();
        $first = Offer::query()->orderBy('id')->pluck('price_cents')->all();

        $this->artisan('migrate:fresh')->assertSuccessful();
        $this->seed();

        $this->assertSame($first, Offer::query()->orderBy('id')->pluck('price_cents')->all());
    }
}

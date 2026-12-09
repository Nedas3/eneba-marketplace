<?php

namespace Database\Seeders;

use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed the application's database. Runs in production too (see app:seed-if-empty),
     * so seeders must not use factories/Faker (dev-only dependencies).
     *
     * One transaction: an interrupted run leaves the database empty (and it is
     * seeded again on the next start), never half-seeded.
     */
    public function run(): void
    {
        DB::transaction(fn () => $this->call([
            CatalogSeeder::class,
            HomepageSeeder::class,
            DemoUserSeeder::class,
        ]));
    }
}

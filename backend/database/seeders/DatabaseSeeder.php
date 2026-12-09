<?php

namespace Database\Seeders;

use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed the application's database. Runs in production too (see app:seed-if-empty),
     * so seeders must not use factories/Faker (dev-only dependencies).
     */
    public function run(): void
    {
        $this->call([
            CatalogSeeder::class,
            HomepageSeeder::class,
            DemoUserSeeder::class,
        ]);
    }
}

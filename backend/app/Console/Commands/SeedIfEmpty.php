<?php

namespace App\Console\Commands;

use App\Models\Product;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

/**
 * Run on every container start (docker/start.sh). Seeds only an empty database,
 * so restarts and redeploys never duplicate data. Seeding happens on the server
 * because key codes are encrypted with the server's APP_KEY.
 */
#[Signature('app:seed-if-empty')]
#[Description('Seed the database if it has no products yet')]
class SeedIfEmpty extends Command
{
    public function handle(): int
    {
        if (Product::query()->exists()) {
            $this->info('Database already has products, skipping seed.');

            return self::SUCCESS;
        }

        $this->info('Empty database, seeding…');

        return $this->call('db:seed', ['--force' => true]);
    }
}

<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;

/**
 * Commands that delete data (migrate:fresh, migrate:refresh, migrate:reset,
 * migrate:rollback, db:wipe) only run against a test database, whose name
 * ends in "_test". Everywhere else, including the local development database
 * and production, Laravel refuses them.
 *
 * Added after `migrate:fresh --env=testing` reset the development database:
 * without a .env.testing file Laravel fell back to .env.
 */
final class DatabaseSafety
{
    public static function isTestDatabase(?string $name): bool
    {
        return $name !== null && str_ends_with($name, '_test');
    }

    public static function guardDestructiveCommands(): void
    {
        DB::prohibitDestructiveCommands(! self::isTestDatabase(DB::connection()->getDatabaseName()));
    }
}

<?php

namespace Tests\Feature;

use App\Support\DatabaseSafety;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class DatabaseSafetyTest extends TestCase
{
    protected function tearDown(): void
    {
        DatabaseSafety::guardDestructiveCommands();    // back to the real rule for this (test) database
        parent::tearDown();
    }

    public function test_only_databases_named_test_count_as_test_databases(): void
    {
        $this->assertTrue(DatabaseSafety::isTestDatabase('eneba_test'));
        $this->assertFalse(DatabaseSafety::isTestDatabase('eneba'));
        $this->assertFalse(DatabaseSafety::isTestDatabase('neondb'));
        $this->assertFalse(DatabaseSafety::isTestDatabase('eneba_test_backup'));
        $this->assertFalse(DatabaseSafety::isTestDatabase(null));
    }

    public function test_tests_run_against_the_test_database(): void
    {
        $this->assertSame('eneba_test', DB::connection()->getDatabaseName());
    }

    public function test_destructive_commands_are_refused_outside_a_test_database(): void
    {
        // As it would be for any database not named *_test.
        DB::prohibitDestructiveCommands(true);

        foreach (['db:wipe', 'migrate:fresh', 'migrate:refresh', 'migrate:reset', 'migrate:rollback'] as $command) {
            $this->artisan($command, ['--force' => true])->assertFailed();
        }

        $this->assertTrue(Schema::hasTable('users'), 'nothing was deleted');
    }
}

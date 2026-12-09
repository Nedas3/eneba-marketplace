<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;

/** Demo account for evaluators; credentials are published in the README. */
class DemoUserSeeder extends Seeder
{
    public const EMAIL = 'demo@example.com';

    public const PASSWORD = 'demo-password';

    public function run(): void
    {
        User::updateOrCreate(
            ['email' => self::EMAIL],
            ['name' => 'Demo Buyer', 'password' => self::PASSWORD],
        );
    }
}

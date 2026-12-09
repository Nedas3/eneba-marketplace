<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

// Trigram matching powers typo-tolerant product search (see build plan, section 6).
return new class extends Migration
{
    public function up(): void
    {
        DB::statement('create extension if not exists pg_trgm');
    }

    public function down(): void
    {
        DB::statement('drop extension if exists pg_trgm');
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Small lookup tables used by store filters.
return new class extends Migration
{
    public function up(): void
    {
        foreach (['platforms', 'regions', 'genres'] as $table) {
            Schema::create($table, function (Blueprint $table) {
                $table->id();
                $table->string('slug')->unique();
                $table->string('name');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('genres');
        Schema::dropIfExists('regions');
        Schema::dropIfExists('platforms');
    }
};

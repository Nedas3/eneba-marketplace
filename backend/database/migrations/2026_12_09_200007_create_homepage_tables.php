<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Homepage layout: which blocks are shown, in what order. Each block's
        // content comes from its own endpoint (App\Enums\HomepageBlockType).
        Schema::create('homepage_blocks', function (Blueprint $table) {
            $table->id();
            $table->string('type', 30);
            $table->string('title');
            $table->unsignedSmallInteger('position');
            $table->boolean('is_active')->default(true);
            $table->json('config')->nullable();             // e.g. {"limit": 12}
            $table->timestamps();

            $table->index(['is_active', 'position']);
        });

        Schema::create('banners', function (Blueprint $table) {
            $table->id();
            $table->string('title');
            $table->string('subtitle')->nullable();
            $table->string('image_url');
            $table->string('link_url');
            $table->unsignedSmallInteger('position');
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('banners');
        Schema::dropIfExists('homepage_blocks');
    }
};

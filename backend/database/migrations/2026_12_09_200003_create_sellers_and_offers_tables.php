<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sellers', function (Blueprint $table) {
            $table->id();
            $table->string('slug')->unique();
            $table->string('name');
            $table->decimal('rating', 3, 2);                // 0.00–5.00
            $table->unsignedInteger('completed_sales')->default(0);
            $table->timestamps();
        });

        // A seller's offer for one product on one platform + region.
        // Stock is not stored: it is the number of available product_keys.
        Schema::create('offers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->foreignId('seller_id')->constrained()->cascadeOnDelete();
            $table->foreignId('platform_id')->constrained();
            $table->foreignId('region_id')->constrained();
            $table->unsignedInteger('price_cents');
            $table->timestamps();

            $table->unique(['product_id', 'seller_id', 'platform_id', 'region_id']);
            $table->index(['product_id', 'price_cents']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('offers');
        Schema::dropIfExists('sellers');
    }
};

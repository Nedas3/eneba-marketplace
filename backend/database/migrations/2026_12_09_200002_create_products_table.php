<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('products', function (Blueprint $table) {
            $table->id();
            $table->unsignedInteger('steam_app_id')->nullable()->unique();
            $table->string('slug')->unique();
            $table->string('name');
            $table->string('type', 20)->index();            // App\Enums\ProductType
            $table->string('short_description', 500)->nullable();
            $table->text('description')->nullable();
            $table->string('cover_image_url')->nullable();
            $table->json('screenshots')->nullable();
            $table->string('developer')->nullable();
            $table->string('publisher')->nullable();
            $table->date('release_date')->nullable()->index();
            $table->unsignedInteger('retail_price_cents');   // official price, used to show discounts
            $table->unsignedTinyInteger('metacritic')->nullable();
            $table->unsignedInteger('sales_count')->default(0)->index();  // popularity sort + bestsellers
            $table->foreignId('parent_id')->nullable()->constrained('products')->nullOnDelete(); // DLC → base game
            $table->timestamps();
        });

        // Trigram index: makes typo-tolerant search (similarity / word_similarity / ILIKE) fast.
        DB::statement('create index products_name_trgm_idx on products using gin (name gin_trgm_ops)');

        Schema::create('genre_product', function (Blueprint $table) {
            $table->foreignId('genre_id')->constrained()->cascadeOnDelete();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->primary(['genre_id', 'product_id']);
            $table->index('product_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('genre_product');
        Schema::dropIfExists('products');
    }
};

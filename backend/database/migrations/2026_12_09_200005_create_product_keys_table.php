<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// The digital keys being sold. A key is available when it is not sold and not
// currently reserved (reserved_until is empty or in the past).
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('product_keys', function (Blueprint $table) {
            $table->id();
            $table->foreignId('offer_id')->constrained()->cascadeOnDelete();
            $table->text('code');                           // encrypted with APP_KEY
            $table->foreignId('order_item_id')->nullable()->constrained()->nullOnDelete();
            $table->timestamp('reserved_until')->nullable();
            $table->timestamp('sold_at')->nullable();
            $table->timestamps();
        });

        // Stock counts and key reservation only look at unsold keys.
        DB::statement('create index product_keys_unsold_idx on product_keys (offer_id, reserved_until) where sold_at is null');
    }

    public function down(): void
    {
        Schema::dropIfExists('product_keys');
    }
};

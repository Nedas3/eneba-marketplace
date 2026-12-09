<?php

namespace Database\Factories;

use App\Enums\ProductType;
use App\Models\Product;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<Product>
 */
class ProductFactory extends Factory
{
    public function definition(): array
    {
        $name = Str::title(fake()->unique()->words(3, true));

        return [
            'slug' => Str::slug($name),
            'name' => $name,
            'type' => ProductType::Game,
            'short_description' => fake()->sentence(),
            'description' => fake()->paragraphs(2, true),
            'release_date' => fake()->dateTimeBetween('-10 years'),
            'retail_price_cents' => fake()->numberBetween(999, 6999),
            'sales_count' => fake()->numberBetween(0, 5000),
        ];
    }
}

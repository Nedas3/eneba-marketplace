<?php

namespace Database\Factories;

use App\Models\Offer;
use App\Models\ProductKey;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<ProductKey>
 */
class ProductKeyFactory extends Factory
{
    public function definition(): array
    {
        return [
            'offer_id' => Offer::factory(),
            'code' => strtoupper(implode('-', str_split(fake()->bothify('?????#####?????'), 5))),
        ];
    }

    public function sold(): static
    {
        return $this->state(['sold_at' => now()]);
    }

    public function reservedUntil(\DateTimeInterface $until): static
    {
        return $this->state(['reserved_until' => $until]);
    }
}

<?php

namespace Database\Seeders;

use App\Enums\HomepageBlockType;
use App\Enums\ProductType;
use App\Models\Banner;
use App\Models\HomepageBlock;
use App\Models\Product;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

/**
 * Homepage layout and banner content. Changing these rows changes the homepage:
 * the frontend has no hardcoded blocks or content.
 */
class HomepageSeeder extends Seeder
{
    public function run(): void
    {
        $blocks = [
            [HomepageBlockType::Banners, 'Featured'],
            [HomepageBlockType::Bestsellers, 'Bestsellers'],
            [HomepageBlockType::Deals, 'Top deals'],
            [HomepageBlockType::NewReleases, 'New releases'],
        ];

        foreach ($blocks as $position => [$type, $title]) {
            HomepageBlock::create([
                'type' => $type,
                'title' => $title,
                'position' => $position + 1,
                'is_active' => true,
                'config' => ['limit' => 12],
            ]);
        }

        // Banners feature the three most popular games that have screenshots.
        Product::query()
            ->where('type', ProductType::Game)
            ->whereNotNull('screenshots')
            ->orderByDesc('sales_count')
            ->limit(3)
            ->get()
            ->each(fn (Product $product, int $i) => Banner::create([
                'title' => $product->name,
                'subtitle' => Str::limit((string) $product->short_description, 120),
                'image_url' => $product->screenshots[0] ?? $product->cover_image_url,
                'link_url' => '/product/'.$product->slug,
                'position' => $i + 1,
                'is_active' => true,
            ]));
    }
}

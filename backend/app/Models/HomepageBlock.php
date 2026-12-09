<?php

namespace App\Models;

use App\Enums\HomepageBlockType;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['type', 'title', 'position', 'is_active', 'config'])]
class HomepageBlock extends Model
{
    protected function casts(): array
    {
        return [
            'type' => HomepageBlockType::class,
            'is_active' => 'boolean',
            'config' => 'array',
        ];
    }
}

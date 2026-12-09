<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\HomepageBlock;
use Illuminate\Http\JsonResponse;

class HomepageController extends Controller
{
    /**
     * Homepage layout: the active blocks in position order, each with the endpoint
     * that feeds it. Reordering, renaming or disabling a block is a database change.
     */
    public function __invoke(): JsonResponse
    {
        $blocks = HomepageBlock::query()
            ->where('is_active', true)
            ->orderBy('position')
            ->orderBy('id')
            ->get()
            ->map(fn (HomepageBlock $block) => [
                'id' => $block->id,
                'type' => $block->type->value,
                'title' => $block->title,
                'endpoint' => $block->type->endpoint((int) ($block->config['limit'] ?? BlockController::DEFAULT_LIMIT)),
            ]);

        return response()->json(['data' => $blocks]);
    }
}

<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Product;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Throwable;

/**
 * Deploy check: proves the API is up and can reach the database.
 * The frontend calls this on load, which also wakes the Render free-tier server.
 */
class HealthController extends Controller
{
    public function __invoke(): JsonResponse
    {
        try {
            $trigram = DB::selectOne("select exists(select 1 from pg_extension where extname = 'pg_trgm') as installed");

            return response()->json([
                'status' => 'ok',
                'db' => 'ok',
                'pg_trgm' => (bool) $trigram->installed,
                'products' => Product::count(),
                'time' => now()->toIso8601String(),
            ]);
        } catch (Throwable $e) {
            report($e);

            return response()->json(['status' => 'degraded', 'db' => 'error'], 503);
        }
    }
}

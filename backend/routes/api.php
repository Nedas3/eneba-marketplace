<?php

use App\Http\Controllers\Api\FilterController;
use App\Http\Controllers\Api\HealthController;
use App\Http\Controllers\Api\ProductController;
use App\Http\Controllers\Api\SearchController;
use Illuminate\Support\Facades\Route;

Route::get('/health', HealthController::class);

Route::get('/products', [ProductController::class, 'index']);
Route::get('/products/{product:slug}', [ProductController::class, 'show']);
Route::get('/filters', FilterController::class);

// Called while the user types (debounced in the frontend), so rate-limited per visitor.
Route::get('/search/suggest', [SearchController::class, 'suggest'])->middleware('throttle:120,1');

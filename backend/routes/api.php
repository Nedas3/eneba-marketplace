<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BlockController;
use App\Http\Controllers\Api\CartController;
use App\Http\Controllers\Api\CheckoutController;
use App\Http\Controllers\Api\FilterController;
use App\Http\Controllers\Api\HealthController;
use App\Http\Controllers\Api\HomepageController;
use App\Http\Controllers\Api\OrderController;
use App\Http\Controllers\Api\OrderPaymentController;
use App\Http\Controllers\Api\ProductController;
use App\Http\Controllers\Api\SearchController;
use Illuminate\Support\Facades\Route;

Route::get('/health', HealthController::class);

// Accounts. Login has its own per-email limit (LoginRequest); register is limited per visitor.
Route::prefix('auth')->group(function () {
    Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:10,1');
    Route::post('/login', [AuthController::class, 'login']);
    Route::middleware('auth:sanctum')->group(function () {
        Route::post('/logout', [AuthController::class, 'logout']);
        Route::get('/me', [AuthController::class, 'me']);
    });
});

// Cart of the signed-in user. Offer ids must be numbers, so anything else is a plain 404.
Route::middleware('auth:sanctum')->prefix('cart')->group(function () {
    Route::get('/', [CartController::class, 'show']);
    Route::put('/items/{offer}', [CartController::class, 'update'])->whereNumber('offer');
    Route::delete('/items/{offerId}', [CartController::class, 'destroy'])->whereNumber('offerId');
    Route::post('/merge', [CartController::class, 'merge']);
});

// Checkout: turns the cart into an unpaid order and holds its keys (see CheckoutService).
Route::post('/checkout', CheckoutController::class)->middleware(['auth:sanctum', 'throttle:20,1']);
// Orders: history, order page (keys once paid) and simulated payment. Buyer only.
Route::middleware('auth:sanctum')->prefix('orders')->group(function () {
    Route::get('/', [OrderController::class, 'index']);
    Route::get('/{order}', [OrderController::class, 'show'])->whereNumber('order');
    Route::post('/{order}/pay', OrderPaymentController::class)->whereNumber('order')->middleware('throttle:20,1');
});

Route::get('/products', [ProductController::class, 'index']);
Route::get('/products/{product:slug}', [ProductController::class, 'show']);
Route::get('/filters', FilterController::class);

// Called while the user types (debounced in the frontend), so rate-limited per visitor.
Route::get('/search/suggest', [SearchController::class, 'suggest'])->middleware('throttle:120,1');

// Homepage: the layout from the database, then one endpoint per block. Browsers may
// reuse a response for 60 s (ETag lets them revalidate cheaply after that).
Route::middleware('cache.headers:public;max_age=60;etag')->group(function () {
    Route::get('/homepage', HomepageController::class);
    Route::prefix('blocks')->group(function () {
        Route::get('/banners', [BlockController::class, 'banners']);
        Route::get('/bestsellers', [BlockController::class, 'bestsellers']);
        Route::get('/deals', [BlockController::class, 'deals']);
        Route::get('/new-releases', [BlockController::class, 'newReleases']);
    });
});

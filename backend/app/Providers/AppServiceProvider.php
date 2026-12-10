<?php

namespace App\Providers;

use App\Payments\FakePaymentProvider;
use App\Payments\PaymentProvider;
use App\Support\DatabaseSafety;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // Simulated payments; swap in a real provider here.
        $this->app->bind(PaymentProvider::class, FakePaymentProvider::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        if ($this->app->runningInConsole()) {
            DatabaseSafety::guardDestructiveCommands();
        }
    }
}

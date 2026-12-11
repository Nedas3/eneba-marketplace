# Backend

The Laravel REST API of the playkeys marketplace (PHP 8.6, Laravel 13, Sanctum, PostgreSQL with `pg_trgm`).

See the [main README](../README.md) for what the project is, the API list, and how to run it locally.

```sh
composer install
cp .env.example .env         # set your local Postgres user
php artisan key:generate
php artisan migrate --seed   # catalogue, homepage and the demo account
php artisan serve            # http://localhost:8000
php artisan test             # PHPUnit, against the eneba_test database
```

Where things are:

- `app/Catalog/`: search, filters, filter counts and sorting.
- `app/Checkout/`: checkout (key holds, idempotency) and payment.
- `app/Payments/`: the `PaymentProvider` interface and the simulated provider.
- `app/Cart/`: cart and guest cart merging.
- `database/data/`: the catalogue fetched once from Steam, and the hand-written gift cards and subscriptions.
- `docker/`: the container start script (migrations, seeding if empty, web server).

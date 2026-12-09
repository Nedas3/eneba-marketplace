#!/bin/sh
# Container entrypoint: bind Apache to Render's $PORT, cache config, migrate, serve.
set -e

PORT="${PORT:-8080}"
sed -i "s/^Listen 80$/Listen ${PORT}/" /etc/apache2/ports.conf
sed -i "s/<VirtualHost \*:80>/<VirtualHost *:${PORT}>/" /etc/apache2/sites-available/000-default.conf

php artisan config:cache
php artisan route:cache
php artisan migrate --force
php artisan app:seed-if-empty

exec apache2-foreground

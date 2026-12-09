# Laravel API image for Render (free web service).
FROM php:8.6-apache

# System libs + PHP extensions: pdo_pgsql for Postgres, mbstring for Laravel.
# (OPcache is built into PHP since 8.5, so it is not installed separately.)
# mbstring is installed only if the base image lacks it: php:8.6 does, and Symfony's
# polyfill hides that from Composer but lacks functions such as mb_strimwidth().
RUN apt-get update \
 && apt-get install -y --no-install-recommends libpq-dev libonig-dev unzip \
 && docker-php-ext-install pdo_pgsql \
 && (php -m | grep -qix mbstring || docker-php-ext-install mbstring) \
 && a2enmod rewrite \
 && rm -rf /var/lib/apt/lists/*

# Fail the build, not the deploy, if an extension Laravel needs is missing.
RUN php -r 'foreach (["mbstring", "pdo_pgsql", "openssl", "tokenizer", "ctype"] as $ext) { if (! extension_loaded($ext)) { fwrite(STDERR, "Missing PHP extension: $ext\n"); exit(1); } } echo "PHP extensions OK\n";'

# Serve Laravel's public/ folder and let its .htaccess do the routing.
ENV APACHE_DOCUMENT_ROOT=/var/www/html/public
RUN sed -ri 's!/var/www/html!${APACHE_DOCUMENT_ROOT}!g' /etc/apache2/sites-available/*.conf \
 && sed -ri 's!AllowOverride None!AllowOverride All!g' /etc/apache2/apache2.conf \
 && mv "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini"

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

WORKDIR /var/www/html

# Install dependencies first so this layer is cached when only app code changes.
COPY composer.json composer.lock ./
RUN composer install --no-dev --no-scripts --no-autoloader --prefer-dist --no-interaction

COPY . .
RUN composer dump-autoload --optimize --no-dev \
 && chown -R www-data:www-data storage bootstrap/cache \
 && chmod +x docker/start.sh

CMD ["docker/start.sh"]

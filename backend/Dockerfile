# ── Stage 1: Build dependencies ──────────────────────────────────
FROM php:8.2-cli AS builder

RUN apt-get update && apt-get install -y \
    libssl-dev \
    pkg-config \
    unzip \
    git \
    curl \
    && rm -rf /var/lib/apt/lists/*

RUN pecl install mongodb && docker-php-ext-enable mongodb

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

WORKDIR /app
COPY composer.json composer.lock ./
RUN composer install --no-dev --optimize-autoloader --no-interaction

# ── Stage 2: Production image ────────────────────────────────────
FROM php:8.2-cli

RUN apt-get update && apt-get install -y \
    libssl-dev \
    supervisor \
    curl \
    && rm -rf /var/lib/apt/lists/*

RUN pecl install mongodb && docker-php-ext-enable mongodb

WORKDIR /app

COPY --from=builder /app/vendor ./vendor
COPY . .

RUN mkdir -p uploads/certs logs && chmod -R 777 uploads logs

COPY docker/supervisord.conf /etc/supervisor/conf.d/supervisord.conf

EXPOSE ${PORT:-8000}

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD curl -f http://localhost:${PORT:-8000}/api/health || exit 1

CMD ["/usr/bin/supervisord", "-c", "/etc/supervisor/conf.d/supervisord.conf"]

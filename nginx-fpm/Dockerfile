FROM php:8.3-fpm-trixie

ARG DEBIAN_FRONTEND=noninteractive

RUN apt-get update \
    && apt-get upgrade -y \
    && apt-get install -y --no-install-recommends \
        ca-certificates \
        curl \
        libfreetype6-dev \
        libicu-dev \
        libjpeg62-turbo-dev \
        libonig-dev \
        libpng-dev \
        libwebp-dev \
        libzip-dev \
        nginx \
        rsync \
        tini \
    && docker-php-ext-configure gd --with-freetype --with-jpeg --with-webp \
    && docker-php-ext-install -j"$(nproc)" gd intl mbstring mysqli opcache zip \
    && apt-mark manual libfreetype6 libicu76 libjpeg62-turbo libonig5 \
            libpng16-16t64 libwebp7 libwebpdemux2 libwebpmux3 libzip5 \
    && apt-get purge -y --auto-remove autoconf dpkg-dev g++ gcc libc6-dev \
            make pkg-config re2c libfreetype-dev libicu-dev libjpeg62-turbo-dev \
            libonig-dev libpng-dev libwebp-dev libzip-dev \
    && rm -f /etc/nginx/sites-enabled/default \
    && ln -sf /dev/stdout /var/log/nginx/access.log \
    && ln -sf /dev/stderr /var/log/nginx/error.log \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

RUN rm -f /var/www/html/index.nginx-debian.html

COPY opencart.ini /usr/local/etc/php/conf.d/opencart.ini
COPY opencart-fpm.conf /usr/local/etc/php-fpm.d/zzz-opencart.conf
COPY nginx.conf /etc/nginx/conf.d/opencart.conf
COPY --chmod=0755 entrypoint.sh run-services.sh /usr/local/bin/

WORKDIR /var/www/html

ENV OPENCART_VERSION=4.1.0.4 \
    PUID=99 \
    PGID=100 \
    TZ=America/New_York

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=45s --retries=3 \
    CMD curl --fail --silent --show-error http://127.0.0.1/ >/dev/null || exit 1

ENTRYPOINT ["tini", "--", "entrypoint.sh"]
CMD ["run-services.sh"]

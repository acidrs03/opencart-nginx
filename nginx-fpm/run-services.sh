#!/usr/bin/env bash
set -Eeuo pipefail

mkdir -p /run/opencart
nginx -t
php-fpm -t

php-fpm --nodaemonize &
fpm_pid=$!
nginx -g 'daemon off;' &
nginx_pid=$!

shutdown() {
    trap '' TERM INT QUIT
    # Stop accepting HTTP requests and let Nginx drain in-flight requests first.
    kill -QUIT "$nginx_pid" 2>/dev/null || true
    wait "$nginx_pid" || true
    kill -QUIT "$fpm_pid" 2>/dev/null || true
    wait "$fpm_pid" || true
    exit 0
}
trap shutdown TERM INT QUIT

# A service exit outside shutdown should restart the whole container.
status=0
wait -n "$fpm_pid" "$nginx_pid" || status=$?
kill -TERM "$fpm_pid" "$nginx_pid" 2>/dev/null || true
wait "$fpm_pid" "$nginx_pid" || true
exit "$((status == 0 ? 1 : status))"

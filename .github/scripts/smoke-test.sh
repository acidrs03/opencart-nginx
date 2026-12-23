#!/usr/bin/env bash
set -euo pipefail

container=$(docker run --detach --platform linux/amd64 "$1")
cleanup() {
    status=$?
    if [[ "$status" != 0 ]]; then
        docker logs "$container" >&2 || true
    fi
    docker rm -f "$container" >/dev/null || true
}
trap cleanup EXIT

for attempt in {1..90}; do
    state=$(docker inspect --format '{{.State.Status}}/{{.State.Health.Status}}' "$container")
    case "$state" in
        running/healthy) break ;;
        exited/* | dead/* | running/unhealthy)
            echo "OpenCart container state is $state." >&2
            exit 1
            ;;
    esac
    sleep 2
done
if [[ "$state" != running/healthy ]]; then
    echo "OpenCart did not become healthy. Last state was $state." >&2
    exit 1
fi

docker exec "$container" curl --fail --silent --show-error --max-time 15 \
    http://127.0.0.1/install/index.php | grep -i OpenCart >/dev/null
docker exec "$container" php -r '
    foreach (["curl", "gd", "intl", "mbstring", "mysqli", "zip"] as $extension) {
        if (!extension_loaded($extension)) {
            fwrite(STDERR, "Missing PHP extension: $extension\n");
            exit(1);
        }
    }
'

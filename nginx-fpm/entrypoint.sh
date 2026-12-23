#!/usr/bin/env bash
set -Eeuo pipefail

readonly app_root="/var/www/html"
readonly release_base_url="https://github.com/opencart/opencart/archive/refs/tags"

log() {
    printf '[opencart] %s\n' "$*"
}

fail() {
    printf '[opencart] ERROR: %s\n' "$*" >&2
    exit 1
}

is_positive_id() {
    [[ "$1" =~ ^[1-9][0-9]*$ ]]
}

configure_runtime_user() {
    is_positive_id "${PUID}" || fail "PUID must be a positive integer"
    is_positive_id "${PGID}" || fail "PGID must be a positive integer"

    local group_name
    group_name="$(getent group "${PGID}" | cut -d: -f1 || true)"

    if [[ -z "${group_name}" ]]; then
        group_name="opencart"
        groupadd --gid "${PGID}" "${group_name}"
    fi

    if [[ "$(id -u www-data)" != "${PUID}" ]]; then
        usermod --non-unique --uid "${PUID}" www-data
    fi
    usermod --gid "${PGID}" www-data
}

bootstrap_opencart() {
    if [[ -f "${app_root}/index.php" ]]; then
        return
    fi

    if find "${app_root}" -mindepth 1 -maxdepth 1 ! -name '.opencart-bootstrap' -print -quit | grep -q .; then
        fail "${app_root} is not empty but has no index.php; refusing to overwrite it"
    fi

    [[ "${OPENCART_VERSION}" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]] \
        || fail "Invalid OPENCART_VERSION: ${OPENCART_VERSION}"

    local work_dir archive source_dir
    work_dir="$(mktemp -d)"
    archive="${work_dir}/opencart.tar.gz"
    source_dir="${work_dir}/source"

    log "Downloading OpenCart ${OPENCART_VERSION}"
    curl --fail --location --retry 3 --output "${archive}" \
        "${release_base_url}/${OPENCART_VERSION}.tar.gz"

    mkdir -p "${source_dir}"
    tar -xzf "${archive}" --strip-components=2 --directory "${source_dir}" \
        "opencart-${OPENCART_VERSION}/upload"

    rsync -a "${source_dir}/" "${app_root}/"
    cp "${app_root}/config-dist.php" "${app_root}/config.php"
    cp "${app_root}/admin/config-dist.php" "${app_root}/admin/config.php"
    printf '%s\n' "${OPENCART_VERSION}" > "${app_root}/.opencart-bootstrap"

    rm -rf -- "${work_dir}"

    log "OpenCart ${OPENCART_VERSION} is ready for web installation"
}

prepare_permissions() {
    # Run recursively only after bootstrap, or when explicitly requested. This avoids
    # a costly traversal of large image/catalog trees on every container restart.
    if [[ -f "${app_root}/.opencart-bootstrap" || "${FIX_PERMISSIONS:-0}" == "1" ]]; then
        log "Setting application ownership to ${PUID}:${PGID}"
        chown -R "${PUID}:${PGID}" "${app_root}"
        chmod 0664 "${app_root}/config.php" "${app_root}/admin/config.php" 2>/dev/null || true
        rm -f "${app_root}/.opencart-bootstrap"
    fi
}

configure_runtime_user
bootstrap_opencart
prepare_permissions

exec docker-php-entrypoint "$@"

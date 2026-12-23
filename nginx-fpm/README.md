# OpenCart on Nginx and PHP-FPM

The `acidrs/opencart-nginx:single-trixie` image runs Nginx and PHP 8.3 FPM in one Debian 13 container. Nginx includes the OpenCart routing configuration and talks to PHP-FPM over a Unix socket inside the container. MariaDB runs separately.

Run these commands from `nginx-fpm/`. The example uses its own Compose project, loopback port `8090`, and appdata directory. Create a separate database and user in your existing MariaDB container. To test an existing store, use a copy of its files and database.

```bash
cp .env.example .env
docker compose pull
docker compose up -d
docker network connect opencart-nginx-test_default YOUR_MARIADB_CONTAINER
```

On Windows PowerShell, use `Copy-Item .env.example .env` for the first step. If you change `COMPOSE_PROJECT_NAME`, use that name before `_default` in the network command.

Open `http://localhost:8090` on the Docker host. In the OpenCart installer, choose MySQLi and use your MariaDB container name, usually port `3306`, and the new database credentials. Move the installer outside the web root after installation.

To test from another machine, set `WEB_BIND` to the host's LAN IP. If Nginx Proxy Manager joins the store's Docker network, it can use `opencart:80` there and forward the public hostname and HTTPS scheme.

Nginx uses its own routing rules. Test any custom Apache rewrite rules or extensions that call standalone PHP scripts over HTTP. The configuration permits OpenCart's storefront, admin and installer index endpoints and the root cron endpoint.

## Store files and updates

Edit themes and extensions under `APPDATA_PATH`. Changing `OPENCART_VERSION` selects the starting release for an empty directory. Back up store files and MariaDB before using OpenCart's upgrade workflow. Keep the same appdata directory and database when refreshing the container image.

For separate stores, give each one its own Compose project name, appdata directory, database, and published port.

## Migrate from the two-container trial

Before switching, back up the existing appdata and database. Stop the old `nginx` and `php` services with the old Compose file. Deploy this Compose file using the same appdata path, MariaDB settings, and published port. If MariaDB is attached to a different Docker network, connect it to the new project's network. If your reverse proxy connects directly over Docker, point its upstream at `opencart:80` on the new project's network.

## Build locally

From `nginx-fpm/`, run `docker build --pull -t local/opencart-nginx:single-trixie .` and set `OPENCART_IMAGE=local/opencart-nginx:single-trixie` in your environment file.

## Verify the VEX assessment

The [OpenVEX document](vex/module-load.vex.json) records findings assessed for the specified image digest. The assessments cover missing Perl modules, missing Kerberos server tools, and conditions absent from the shipped Nginx configuration. Reassess them if you change the image or its runtime configuration.

To check the registry attestation with Docker Scout, trust the maintainer's author identifier alongside Docker's.

```bash
docker scout cves --platform linux/amd64 --vex-author '^acidrs$,<.*@docker.com>' \
  registry://acidrs/opencart-nginx:single-trixie
```

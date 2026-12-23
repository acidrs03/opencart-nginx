# OpenCart on Nginx and PHP-FPM

Run OpenCart using one `linux/amd64` image, `acidrs/opencart-nginx:single-trixie`. It includes Nginx with OpenCart routing and protected-path rules, plus PHP 8.3 FPM on Debian 13. Use an existing MariaDB server and a persistent directory for the store files.

This is a trial release. Test it with a copy of your store before switching a live deployment, especially if your extensions use standalone PHP endpoints or custom Apache rewrite rules.

## Quick start

Create a dedicated database and user in MariaDB. Save this as `compose.yaml`. Replace the appdata path with the directory for your test store. The example defaults to OpenCart 4.1.0.4 for an empty appdata directory.

```yaml
name: opencart-nginx-test
services:
  opencart:
    image: acidrs/opencart-nginx:single-trixie
    restart: unless-stopped
    stop_grace_period: 30s
    environment:
      OPENCART_VERSION: "4.1.0.4"
      PUID: "99"
      PGID: "100"
    ports:
      - "127.0.0.1:8090:80"
    volumes:
      - /mnt/user/appdata/opencart-nginx-test/www:/var/www/html
```

```bash
docker compose pull
docker compose up -d
docker network connect opencart-nginx-test_default YOUR_MARIADB_CONTAINER
```

Run the network command once per MariaDB container. Open `http://localhost:8090` from the Docker host. In the installer, select MySQLi, use the MariaDB container name as the database host, and enter the database credentials. Move the installer outside the web root after setup.

To test from another machine, replace `127.0.0.1` in the port mapping with the Docker host's LAN IP. If Nginx Proxy Manager joins the test network, it can forward HTTP to `opencart:80` and pass the public hostname and HTTPS scheme. For a fresh install behind a proxy, use the intended HTTPS hostname during setup.

## Persistent data and updates

The container keeps store files at `/var/www/html`. The default worker UID and GID, `99:100`, match Unraid's usual `nobody:users`. Keep each store's files, database, host port, and Compose project separate.

Update the runtime image with `docker compose pull` followed by `docker compose up -d`. To update OpenCart itself, back up the appdata and MariaDB database and use OpenCart's upgrade workflow. The `OPENCART_VERSION` setting only selects the initial release for an empty appdata path.

## Migrate from the two-container trial

Back up the store, stop the old `nginx` and `php` services, and start this setup with the same appdata, database settings, and host port. Reconnect MariaDB if the Compose project uses a new network. For Docker-network proxy routing, use `opencart:80` as the new upstream.

## Security assessments

The image includes a digest-scoped OpenVEX attestation. It documents findings for absent Perl modules and Kerberos server tools, plus Nginx findings whose required features are disabled in the shipped configuration. Reassess the statements if you install extra software or change the Nginx configuration.

```bash
docker scout cves --platform linux/amd64 --vex-author '^acidrs$,<.*@docker.com>' \
  registry://acidrs/opencart-nginx:single-trixie
```

# OpenCart on Nginx

The [single-container setup](nginx-fpm/README.md) runs Nginx and PHP-FPM together on Debian 13 and uses your existing MariaDB server. The Compose file pulls `acidrs/opencart-nginx:single-trixie`. The Dockerfile, Compose file, and environment example are in `nginx-fpm/`.

## Update checks

[Check OpenCart image updates](https://github.com/acidrs03/opencart-nginx/actions/workflows/update-check.yml) runs daily at 08:17 UTC and can also run on demand. It checks the published image for Debian package upgrades (including security updates), compares its PHP base image against the latest digest for the same tag, and looks for newer stable OpenCart releases. Available updates go into one tracking issue for review. The workflow records every run in GitHub Actions. Image builds and Docker Hub releases are manual.

## Publish an image update

Run [Publish OpenCart image](https://github.com/acidrs03/opencart-nginx/actions/workflows/publish-image.yml) from `main` after merging your changes. It rebuilds the `linux/amd64` image with current upstream packages, then checks container health, the OpenCart installer, and required PHP extensions.

| Mode | Result |
| --- | --- |
| `test` (default) | Builds and tests on GitHub without a Docker Hub credential. |
| `candidate` | Pushes and tests a `build-…` tag for review. The run summary shows its digest. |
| `publish` | Pushes and tests a `build-…` tag, then moves `single-trixie` to that exact digest after the tests pass. |

For the two publishing modes, add a Docker Hub personal access token with **Read & Write** access to the GitHub `dockerhub` environment as `DOCKERHUB_TOKEN`. Registry builds include an SBOM and build provenance.

If a release needs VEX statements, use `candidate`. Review the [existing assessment](nginx-fpm/vex/module-load.vex.json) against the new image and attach newly verified statements to the candidate with Docker Scout. Promote the resulting candidate index with `docker buildx imagetools create --tag acidrs/opencart-nginx:single-trixie acidrs/opencart-nginx:build-<run-id>-<attempt>`. The existing VEX applies to its recorded digest. A new build needs its own assessment.

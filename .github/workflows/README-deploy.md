# Deployment (Altare)

This repo deploys to Altare as a **Docker app** via GitHub Actions on pushes to `main`.

## Required GitHub secrets

- `ALTARE_TOKEN` (required): Altare API token (Team → Settings → API tokens). Used by `altr`.
- `APP_ENV_FILE` (recommended): full contents of your `.env` (app secrets like `APP_KEY`, Google OAuth, etc.).
- `GHCR_PULL_TOKEN` (required if GHCR package is private): a GitHub PAT with `read:packages` so Altare can pull the image.

## Altare-managed service env vars

Set these in the Altare app (console or `altr docker env set`) when you attach MySQL/Valkey/Redis.
The container entrypoint maps them to the app's expected variables without changing app code:

- MySQL: `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE` (+ optional `MYSQL_URL`)
  -> mapped to `DATABASE_URL=mysql://...`
- Redis/Valkey: `REDIS_HOST`, `REDIS_PORT`, `REDIS_USERNAME`, `REDIS_PASSWORD`, `REDIS_TLS` (+ optional `REDIS_URL`)
  -> mapped to `REDIS_URL=redis(s)://...`

Also set these later when you know the domain:
- `APP_URL=https://<your-domain>`
- `GOOGLE_REDIRECT_URI=https://<your-domain>/auth/google/callback`

## Notes

- The container runs `./app migrate --force` on boot, then starts the web server and a `queue:work` process.
- The app listens on `SERVER_PORT` (default `8080`), which matches the Altare port.
- To create the app manually first: `altr docker create uptime-go ghcr.io/<owner>/uptime-go:latest --port 8080`

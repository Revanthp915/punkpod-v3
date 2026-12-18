# PunkPod run and deployment guide

PunkPod includes a dependency-free browser UI and a versioned Fastify/SQLite
API. Docker Compose runs the Nginx frontend and API together with persistent
SQLite and private-media storage in the `punkpod-data` volume. The bundled
Compose service runs in production mode: session authentication is required and
demo identity is disabled.

## Prerequisites

- Node.js 22+ (Node 24 LTS recommended) for the frontend and backend checks.
- Docker Desktop (Windows) or Docker Engine plus the Compose plugin (Linux) for
  the container path.
- HTTPS and a TLS-terminating reverse proxy before any public deployment.

## Local preview and API

From the repository root:

```bash
npm test
npm run serve
```

Open `http://localhost:4173`. `dev-server.cjs` serves the browser files and
proxies `/api/*` to `127.0.0.1:8787`. For this local compatibility path, the
frontend may send explicit `X-Demo-Auth: true` and `X-User-Id` headers; this
mode is intended for local development and tests only.

In a second terminal, start the API from `backend/`:

```bash
npm install
npm run typecheck
npm run build
npm run dev
```

Set `DATABASE_FILE` and `MEDIA_DIRECTORY` when you need an isolated database or
private-media directory. Migrations `001_initial.sql` through
`009_learning_profiles.sql` run in order when the service starts.

## Windows

PowerShell may select `npm.ps1` and block it under the local execution policy.
Use `npm.cmd`, and if Node is not on `PATH`, prepend its install directory:

```powershell
$env:Path = "C:\Program Files\nodejs;$env:Path"
npm.cmd test
npm.cmd run serve
```

To run the container stack:

```powershell
Copy-Item .env.production.example .env
docker compose up --build -d
Invoke-WebRequest -UseBasicParsing http://localhost:8080/
Invoke-RestMethod http://localhost:8080/health
```

Open `http://localhost:8080` and register an account. Stop it with
`docker compose down`; add `-v` only when intentionally deleting the named
database/media volume.

## Linux

```bash
npm test
npm run serve
```

For the container stack:

```bash
cp .env.production.example .env
docker compose up --build -d
curl -f http://localhost:8080/
curl -f http://localhost:8080/health
```

Stop it with `docker compose down`. Put a TLS-terminating reverse proxy in
front of the container for a public deployment, set `PUBLIC_ORIGIN` to the
exact browser origin, and set the proxy's `server_name` instead of exposing
Nginx directly to the internet.

## Authentication and media configuration

- Production uses the HTTP-only `punkpod_session` cookie and CSRF tokens from
  the auth response. Do not copy cookies or tokens into logs or bug reports.
- `ALLOW_DEMO_AUTH` must remain `false` in production. The bundled Nginx config
  strips legacy demo identity headers before forwarding requests.
- `PUBLIC_ORIGIN` is optional for same-origin Compose use, but should be set to
  the exact `https://...` origin behind a reverse proxy.
- `MEDIA_DIRECTORY` must be outside the frontend web root and on protected
  persistent storage. Profile photos are limited to 2 MiB.
- Password reset and email verification require a configured mailer adapter;
  no provider credentials are included in this repository.
- Cross-network WebRTC requires HTTPS and suitable STUN/TURN configuration.
  SDP/ICE is transient and no media recording is implemented.

## Backup and restore

Stop the API before taking a consistent SQLite backup, or use SQLite's backup
API from an operational tool. Back up the database and the private media
directory together, encrypt backups at rest, restrict access, and test a
restore into an isolated directory before replacing a live volume. Never upload
`backend/data/punkpod.db`, media files, `.env`, cookies, or auth tokens to the
repository.

## Release checklist

1. Run the root tests and, from `backend/`, `npm test`, `npm run typecheck`, and
   `npm run build`.
2. Apply the migrations to a disposable copy and verify backup/restore before
   touching the live volume.
3. Build with `docker compose build --no-cache` and verify both health checks.
4. Review `PUBLIC_ORIGIN`, cookie/TLS behavior, CORS, media permissions, and
   proxy header stripping.
5. Exercise register, login, session restoration, logout, password recovery,
   profile-photo ownership, task/focus sync, moderation and RTC authorization.
6. Configure monitoring, encrypted backups, mail delivery and STUN/TURN before
   onboarding real users. Do not claim a public deployment until those checks
   have actually run.

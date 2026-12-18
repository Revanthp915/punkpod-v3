# PunkPod

PunkPod is a focused co-study workspace for people who want to find compatible study partners, plan realistic goals, and make focus time stick.

## Current build

This repository contains a polished browser UI plus a Node.js/Fastify API MVP. The UI still works as a local preview when the API is unavailable, while Docker Compose runs the frontend and persistent SQLite backend together. It includes:

- Responsive PunkPod landing page and visual identity.
- Dashboard with daily goals, completion percentage, streak, activity and study shortcuts.
- Matching flow for random pods, preferred matches, one-to-one study and private groups.
- Language and learning-path selection across English, Telugu, Hindi, Malayalam, Kannada and Tamil.
- Searchable education catalogue with exams, degrees, careers and research pathways kept as separate types.
- Versioned learning taxonomy with searchable aliases, source/verification metadata, context-specific subjects, one-time onboarding, multiple learning profiles and session-only subject overrides.
- Study room with default-muted controls, timer, participant states, text chat, reactions/raise-hand feedback and reconnection-friendly room state.
- Optional authenticated live-media signalling for real pods. Camera and microphone remain off until the user explicitly enables them; media is not recorded.
- Friendly wellness reminder after 60 minutes of continuous active focus; pauses do not count, and a meaningful break resets the interval.
- Server-backed room chat with member-only retrieval, 2,000-character validation, 30-day deletion, reports and administrator-reviewed room moderation.
- Optional women-only one-to-one matching preference enforced by the backend without silent fallback; profile supports optional age, private gender, safe cartoon avatar IDs and protected 2 MiB profile-photo storage.
- Statistics view that distinguishes recorded focus time from self-reported task completion.
- Local preview persistence using `localStorage`; Docker/API persistence uses SQLite in a named volume.
- Session authentication uses HTTP-only cookies, CSRF tokens and server-side scrypt password hashes. Local non-production tests may use explicit demo headers; production disables demo identity.
- Beginner-readable source with no secrets or external service credentials.

## Run locally

No package manager is required to open the browser build. Open `index.html` in a modern browser. For a local HTTP server, use any static server available on your machine, for example:

```powershell
# If Python is installed
python -m http.server 4173
# then open http://localhost:4173
```

The browser preview has no runtime dependencies. Node.js 22+ is used only for
the pure domain test suite:

```bash
npm test
```

For a local HTTP server, run `npm run serve` (or `npm.cmd run serve` in
PowerShell when script execution policy blocks `npm.ps1`), then open
`http://localhost:4173`. The included `dev-server.cjs` avoids requiring Python.
See `docs/DEPLOYMENT.md` for Windows/Linux Docker commands.

## Docker Compose (frontend + API)

The included `Dockerfile`, `backend/Dockerfile`, `nginx.conf` and
`docker-compose.yml` provide a repeatable frontend/API deployment:

```bash
docker compose up --build -d
```

The default URL is `http://localhost:8080`; set `PUNKPOD_PORT` in `.env` to
change the host port. Nginx proxies `/api/*` to Fastify. The backend uses
session authentication in production. Non-production local runs can opt into
the explicit `X-Demo-Auth: true` plus `X-User-Id` compatibility path; the
Docker Compose service disables it.

## Backend API

The `backend/` directory contains a TypeScript Fastify API with SQLite
persistence and a seeded catalogue. From `backend/`, run `npm install`, then
`npm run typecheck`, `npm run build`, `npm test`, and `npm start`. API routes are
versioned under `/api/v1`; migrations `001_initial.sql` through
`009_learning_profiles.sql` are applied in order at startup.

The API includes account registration/login, session revocation and CSRF
protection; taxonomy browsing and missing-entry requests; persistent learning
profiles; context-aware matching; task periods and idempotent focus events;
Asia/Kolkata statistics; protected profile photos; room reports, scoped
restrictions, suspensions and appeals; and short-lived WebRTC signalling. See
`backend/README.md` for route and configuration details.

## Remaining deployment work

The current implementation still needs operational work before a public launch:

1. Run behind HTTPS with a real `PUBLIC_ORIGIN`, secure operational headers and a reviewed reverse-proxy configuration.
2. Choose a production database/backup strategy if one SQLite instance and persistent disk are not sufficient for the expected load.
3. Configure a real mailer for password reset and email verification, and exercise the account-recovery flows.
4. Configure suitable STUN/TURN infrastructure for cross-network WebRTC; local signalling and browser negotiation are implemented, but no hosted media service is included.
5. Add CI, browser/device permission tests, accessibility checks, monitoring, encrypted backups and an operational secret-management process.
6. Integrate a payment sandbox only if the product scope is approved; no payment provider or entitlement billing is configured.

The 30-day chat policy applies to room and direct-message records. Cleanup runs
when the API starts and hourly while it is running. SQLite and private profile
media are persistent only where the deployment provides protected disk/volume
storage; they are not cloud storage by themselves. Audio/video recording is
not implemented.

The current test suites cover frontend timer/domain rules and backend auth,
activity, media, task, focus, room, moderation and migration compatibility.
The browser UI remains intentionally dependency-free.

See `docs/DELIVERY_STATUS.md` for the verified limitations and handoff.

## Safe configuration

Copy `.env.example` when the production service is introduced. Never commit `.env`, API keys, payment secrets, or real user data.

# PunkPod API

Fastify + TypeScript + SQLite API. Dependencies are installed from the lockfile
and the service runs database migrations in filename order at startup.

```sh
npm install
npm run dev
```

The API is versioned under `/api/v1`. Set `DATABASE_FILE` to choose the SQLite
file, `MEDIA_DIRECTORY` for private profile-photo storage, and `PUBLIC_ORIGIN`
when a reverse proxy serves the browser from a known origin. `PREMIUM_ENABLED`
defaults to false. The Docker image runs with `NODE_ENV=production`, disables
demo identity, and stores the database and private media below `/app/data`.

## Authentication

Register and login issue an HTTP-only `punkpod_session` cookie plus a CSRF token.
Mutating authenticated requests must send that token in `X-CSRF-Token`; the
server also checks the browser `Origin`. Passwords use per-user salts and async
`scrypt`; sessions store only token hashes and expire after seven days by
default. Password-reset and email-verification records are implemented, but
delivery requires an injected mailer adapter and is not configured here.

For local tests only, non-production runs may accept `X-Demo-Auth: true` with an
explicit `X-User-Id`. Set `ALLOW_DEMO_AUTH=false` to disable it. Production
always rejects demo identity. Do not expose demo mode to real users.

## Learning taxonomy and profiles

Migration `009_learning_profiles.sql` adds an extensible taxonomy rather than
frontend-only dropdown values. `GET /api/v1/taxonomy` and
`GET /api/v1/taxonomy/:id` expose searchable canonical entries, aliases,
category paths, entity types, source metadata, verification status and starter
curriculum versions. `POST /api/v1/taxonomy/requests` records authenticated
requests for missing entries.

Authenticated accounts can use `GET /api/v1/learning-profiles`,
`POST /api/v1/learning-profiles`, `PUT /api/v1/learning-profiles/:id`, the
default-profile route, and the delete route. Profiles preserve separate
pathway, programme, stage, specialisation, primary-subject and interest
identifiers, language preferences, study style and session goal. A separate
`learning_session_contexts` record supports a temporary subject override
without overwriting the saved profile. Legacy `profiles.learning_path` values
are retained and mapped where a safe starter mapping exists.

The seeded catalogue is broad but intentionally not exhaustive. Official
source URLs and verification labels are stored where they were available to
the starter data; curriculum structures that vary by institution or cycle are
represented as versionable metadata rather than asserted as universal.

## Data and room features

Room and direct messages are retained for 30 days and cleaned at startup and
hourly. Message text is limited to 2,000 characters. Profile updates accept
`age` (13-120), `gender` (`female`, `male`, `nonbinary`, or `unspecified`),
`matchingPreference` (`any` or `women-only`), and a safe `avatarId`.

Profile photos use `PUT /api/v1/profile/photo`, `GET /api/v1/profile/photo`,
and `DELETE /api/v1/profile/photo`. They are owner-isolated, limited to 2 MiB,
validated/re-encoded, and stored outside the frontend web root. PNG works with
the built-in validator; JPEG/WebP re-encoding uses the installed `sharp`
dependency.

Task endpoints support `today`, `week`, and `month`, preserve completion per
task, and accept client event IDs for idempotent creation. Focus sessions record
planned and active seconds, completion status, mode, optional task attribution,
and idempotent client event IDs. `/api/v1/focus-stats?period=today|week|month`
returns Asia/Kolkata period boundaries, daily totals, task attribution,
Pomodoro/break totals, completions, goals, previous-period comparison, and
streak data.

RTC signalling is available under `/api/v1/pods/:id/rtc/*`. It uses short-lived
in-memory presence/session state, bounded SDP/ICE payloads, polling events, and
optional STUN/TURN configuration. SDP/ICE and media are not persisted or
recorded. The browser client keeps camera and microphone disabled until the
user explicitly enables them; cross-network use still requires HTTPS and a
suitable STUN/TURN deployment.

Members can submit `POST /api/v1/reports`. Moderators are users whose database
`role` is `admin`; they can review `GET /api/v1/admin/reports`, decide with
`PATCH /api/v1/admin/reports/:id` using `dismissed`, temporary `restricted`
(1-30 days), or `removed`, and inspect `GET /api/v1/admin/moderation/audit`.
Separate admin suspension routes support scoped temporary restrictions and
permanent bans, with revoke and appeal endpoints. There is no automatic
recording or external moderation service.

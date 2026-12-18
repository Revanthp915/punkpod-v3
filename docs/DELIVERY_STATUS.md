# PunkPod delivery status

## Verified in this environment

- The workspace was initially empty apart from OmniRush/OpenCode configuration.
- OmniRush extension inspection exposed Google Workspace and image-generation actions, but no GitHub action, database service, deployment service, or real-time media service.
- The web interface remains dependency-free HTML, CSS and browser JavaScript so it can be inspected without installing a frontend starter kit.
- Local state is persisted under the `punkpod-state` browser storage key.
- The `backend/` API now includes Fastify routes, ordered SQLite migrations, a seeded catalogue, configurable entitlements, session authentication, tasks, focus events, statistics, matching, invitations, protected profile media, moderation and transient RTC signalling. Docker Compose connects it to the Nginx frontend through `/api/`.
- The study-room preview now preserves the selected learning path, uses six-person standard pods and a separately labelled 128-seat public commons, derives task/focus counts from local state, and records completed focus/break timers separately.
- The room preview includes emoji insertion, per-message local reactions, persistent local pod IDs/invitation codes, and a local private one-to-one conversation with an explicit return-to-group action. API-backed room message history and posting are implemented when a matched backend pod is available.
- The backend now persists room reactions and authorized pod-scoped direct messages, and records completed focus/break sessions with an optional break category. Existing SQLite files are upgraded with the new session column at startup.
- The add-on safety migration adds 30-day room/direct chat cleanup, reports, room restrictions, moderation audit records, private profile metadata and backend-enforced women-only matching. Profile photos are validated, re-encoded where supported, owner-isolated and stored outside the frontend web root.
- The timer enhancement now keeps Standard Focus at a 60-minute default, provides editable standard/Pomodoro/break settings, and adds a separate near-black Pomodoro chamber with a synchronized circular countdown. Short and long break defaults are 10 and 20 minutes, with an adjustable four-interval long-break cycle.
- Task periods now support Today, This Week, and This Month in the browser UI and backend API, with backward-compatible migration of existing tasks to Today and period-specific progress.
- Profile setup retains private age/gender fields, built-in avatars and optional protected server-backed image upload with a local fallback.
- Achievements are locally deduplicated for genuine first focus/task completions, and participant reporting uses an accessible dialog while preserving server-side moderation checks.
- The browser room now exposes explicit live-media join/status/device controls for real pods. StudyMedia keeps camera and microphone disabled until explicit user action, reports participant/connection state, and leaves the transient RTC session on room exit.
- Authenticated session restoration, production-safe omission of demo headers after login, CSRF token reuse and ordered migrations are wired into the browser/API path.
- Migration `009_learning_profiles.sql` adds an additive taxonomy graph, aliases, reusable relationships, curriculum/examination version metadata, multiple account-owned learning profiles, session context overrides, taxonomy requests and pod learning-context columns.
- The starter taxonomy covers the 27 requested top-level fields plus configurable seed entries for school stages, engineering branches, technology skills, MBBS/BDS and other health pathways, sciences, commerce/CA/CS/CMA, law, humanities, applied disciplines, competitive examinations, professional certifications and research. Similar labels such as MBBS Pediatrics, postgraduate Pediatrics, entrance Pathology and Pediatric and Preventive Dentistry have distinct IDs and paths.
- The browser now provides searchable onboarding with progressive conditional selectors, one primary subject plus interests, language/study-goal preferences, saved-profile management, a category browser with breadcrumbs and a session-only subject override. Authenticated first login opens onboarding when no completed profile exists.
- Matching persists the selected profile/session context and scores compatible pods using subject, language, study style, goal, learning path and capacity while retaining the six-person standard pod limit.
- Verification completed with Node v24.22.0: root frontend/domain/learning tests passed 31/31, `node --check app.js` passed, backend tests passed 33/33, and backend `npm run typecheck` plus `npm run build` passed. A temporary fresh database with migration 009 and the earlier backend regression suite both migrated successfully.

## Not claimed as complete

The following have **not** been claimed or simulated:

- A public production deployment, HTTPS/TLS termination, or a hosted server-backed database. SQLite is suitable for this MVP/single-instance path, not horizontal production scale.
- Cross-network WebRTC media. The browser client and in-memory signalling path are implemented, but real use still needs HTTPS and suitable STUN/TURN infrastructure; no hosted websocket or media service is configured.
- A completed manual browser/device-permission test pass. Local tests do not prove camera/microphone permissions or two-browser negotiation.
- The focus reminder is client-side because the timer is currently browser-driven; server-recorded focus sessions remain separate from reminder state. Admin provisioning, mail delivery, cloud database hosting, and production WebRTC infrastructure remain deployment requirements.
- Password-reset and email-verification delivery. The backend exposes an injectable mailer boundary but no provider is configured.
- Live payments, subscriptions, renewal, cancellation, or payment webhooks.
- GitHub repository creation, commit, or push.
- Docker build/compose verification in this environment; Docker was not available in the earlier run.
- The initial taxonomy is a broad starter catalogue, not an exhaustive list of every Indian institution, board, university, regulator or examination cycle. A maintainer must review and extend entries using the stored source metadata and version fields.

The UI presents these boundaries honestly. It is a functional browser preview, not a production-ready multi-user service.

## Exact next handoff

On a developer machine with Node.js 22+, run the root tests and from
`backend/` run `npm test`, `npm run typecheck`, and `npm run build`. Then run a
manual browser flow for auth/session restoration, Standard Focus/Pomodoro,
tasks/statistics, profile media, room moderation and explicit RTC permissions.
Use `docs/DEPLOYMENT.md` for Docker Compose and production hardening. Do not
add real credentials, private media, databases, or auth tokens to this
repository; do not commit or push until the user explicitly asks.

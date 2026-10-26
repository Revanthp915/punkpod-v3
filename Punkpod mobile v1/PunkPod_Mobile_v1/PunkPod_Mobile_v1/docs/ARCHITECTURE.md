# PunkPod Mobile architecture

## Product boundary

PunkPod Mobile v1 is a separate native Flutter Android/iOS application. The existing website is outside this repository and is intentionally untouched. The `mobile/` directory is the native Flutter client boundary. The checked-in client includes the shared Dart flow plus separate Android and iOS platform projects; platform SDKs are still required to build them.

## Runtime shape

```text
Flutter mobile client
  ├─ Supabase Auth (email and future approved providers)
  ├─ PostgREST / Realtime (RLS-protected public schema)
  └─ Edge Functions
       ├─ matching: read-only compatibility suggestions
       └─ session-summary: deterministic focus-session recap
          |
          v
Supabase Postgres
  ├─ profiles and preferences
  ├─ study categories and goals
  ├─ pods and memberships
  ├─ focus sessions
  ├─ friendships and notifications
  └─ moderation reports, actions, and blocks
```

## Request paths

1. A user authenticates with Supabase Auth.
2. The client sends the access token as a bearer token to PostgREST, Realtime, or an Edge Function.
3. Postgres RLS evaluates `auth.uid()` for every table exposed through the API.
4. Edge Functions create a user-scoped Supabase client using the request bearer token. They do not require a service-role key for the current read/write paths.
5. The client renders success only after the response is verified. The current demo-only preview shows **DEMO MODE** and must not claim persistence.

## Data ownership

- A profile, preference row, focus session, friendship request, notification read state, and block belong to the authenticated user unless a policy explicitly grants a pod or moderation role.
- Discoverable pods and public profiles can be read by authenticated users, subject to block and visibility checks.
- Pod membership is the boundary for shared pod data.
- Moderation actions are limited to profiles with `account_role` set by trusted server-side administration. The client cannot promote itself.

## Offline and realtime posture

The client is online-first when Supabase is configured and uses a visibly labelled, in-memory demo repository when it is not. It does not promise offline writes or conflict resolution. The backend publishes pod membership, focus-session, notification, and pod-message tables for Realtime. The mobile repository keeps the subscription boundary explicit; any live channel should still be scoped to an authenticated pod member.

## Deployment boundary

- Local development uses the Supabase CLI and a Docker-compatible runtime.
- Hosted deployment uses a separately created Supabase project and project secrets managed outside git.
- Mobile release signing, Android application IDs, iOS bundle IDs, and deep-link settings are platform concerns documented in [`SETUP_ANDROID_IOS.md`](SETUP_ANDROID_IOS.md).
- No website route, website database, or website deployment is part of this backend.

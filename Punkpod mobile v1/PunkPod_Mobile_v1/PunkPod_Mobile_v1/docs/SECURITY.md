# PunkPod security model

## Trust boundaries

- The Flutter client is untrusted. Public/publishable or anon keys may be embedded because authorization is enforced by Postgres RLS, not by key secrecy.
- `auth.users` is the identity source. The public `profiles` table contains app-facing fields only.
- Edge Functions receive a bearer token and construct a user-scoped Supabase client. The current scaffolds do not read or embed a service-role key.
- Moderator/admin roles are database fields controlled by trusted administration; the profile trigger prevents a normal profile update from changing the role.

## RLS rules

RLS is enabled across `0011_rls_policies.sql`, `0012_onboarding_preferences.sql`, and `0013_pod_messages_realtime.sql` for profiles, taxonomy, preferences, pods, memberships, focus sessions, friendships, notifications, reports, moderation actions, blocks, custom goals, and pod messages. The main guarantees are:

- Users can create and edit only their own profile preferences, focus sessions, friendship requests, and blocks.
- Public profiles and discoverable pods are visible only to authenticated users and are hidden by a block relationship.
- Pod members can read pod membership and shared focus-session rows; managers can manage memberships.
- Notifications are recipient-owned.
- Pod messages are readable and writable only for active pod members; message edits/deletes are limited to the author or pod manager.
- Reports can be created by the reporter and reviewed by a moderator/admin.
- Moderation actions are moderator/admin-only.

The SQL helper functions use `SECURITY DEFINER` with an explicit `search_path` to avoid RLS recursion while checking membership, friendship, profile visibility, or moderation role. Their execute privilege is limited to authenticated policy callers rather than exposing them as anonymous RPC helpers. Keep those functions small and review any future expansion carefully.

## Authentication and function controls

- Both Edge Functions have `verify_jwt = true` in `config.toml`.
- Functions reject missing/invalid bearer tokens before querying application data.
- Function input is validated for method, UUID shape, and bounded list sizes.
- Matching is read-only.
- Realtime publication membership does not bypass RLS; clients must still authenticate and satisfy the pod-message policies. Session summaries update only a session owned by the authenticated caller.
- CORS is permissive for bearer-token mobile requests; if a browser client is later added, narrow the allowed origin and keep token handling explicit.

## Secrets and data handling

- Never commit `.env`, service-role keys, signing keys, OAuth client secrets, or database passwords.
- Never place a service-role key in Flutter, Android resources, iOS plist files, screenshots, seed data, or docs.
- Use Supabase project secrets for future third-party integrations and an ignored local function environment file for local-only values.
- Keep profile bios, notes, moderation details, and session summaries out of analytics unless the user has opted in and the data flow is documented.

## Abuse controls to add before production

The schema gives a foundation, not a complete abuse program. Before a public launch, add product-reviewed rate limits for friendship requests, reports, and function calls; an account deletion workflow; audit retention; notification preferences; content limits; and operational alerting. Do not claim these controls are implemented by this scaffold.

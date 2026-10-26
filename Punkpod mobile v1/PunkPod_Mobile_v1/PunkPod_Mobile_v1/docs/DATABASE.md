# PunkPod database

## Migration order

Migrations are intentionally ordered so foreign keys and trigger dependencies can be created safely:

| File | Responsibility |
| --- | --- |
| `0001_extensions.sql` | UUID generation extension. |
| `0002_profiles.sql` | Profiles and trusted account roles. |
| `0003_study_taxonomy.sql` | Study categories, goals, and profile goal selections. |
| `0004_language_preferences.sql` | Supported languages and per-profile preferences. |
| `0005_pods.sql` | Pods and membership lifecycle. |
| `0006_focus_sessions.sql` | Focus sessions, status, sharing, and summary storage. |
| `0007_friendships.sql` | Friendship requests and accepted friendships. |
| `0008_notifications.sql` | In-app notification records. |
| `0009_moderation.sql` | Reports, moderation actions, and profile blocks. |
| `0010_indexes_triggers.sql` | Query indexes, timestamps, auth profile creation, capacity checks, and notifications. |
| `0011_rls_policies.sql` | RLS helper functions and policies for the initial public tables. |
| `0012_onboarding_preferences.sql` | Interface language, duration/availability/preferences, and custom goals. |
| `0013_pod_messages_realtime.sql` | Pod conversations, message RLS, and Realtime publication membership. |

`supabase/seed.sql` contains repeatable reference data only. It does not create auth users, profiles, memberships, friendships, sessions, or moderation records.

## Table map

### Identity and preferences

- `profiles` — one row per `auth.users` record; public display fields plus trusted `account_role`.
- `study_categories` and `study_goals` — curated taxonomy used by pods, sessions, and matching.
- `profile_study_goals` — a user's selected goals and priority.
- `languages` — supported language reference rows.
- `profile_language_preferences` — language proficiency and learning intent.
- `profile_custom_goals` — user-authored goals for courses or examinations outside the curated taxonomy.
- `profiles.interface_language`, `preferred_session_minutes`, availability, level, and notification/sound preferences — editable onboarding preferences.

### Collaboration and focus

- `pods` — bounded study groups with private or discoverable visibility.
- `pod_memberships` — owner, moderator, member, invited, left, and removed states.
- `focus_sessions` — planned, active, completed, or cancelled sessions with optional pod/category/goal context and a JSON summary.
- `pod_messages` — bounded pod conversation messages available to active members and published to Supabase Realtime.

### Social and safety

- `friendships` — one row per unordered pair, with pending/accepted/declined/blocked state.
- `notifications` — recipient-owned in-app notifications; triggers create friendship request/acceptance and pod invite notifications.
- `reports` — one target per report: profile, pod, or focus session.
- `moderation_actions` — moderator-only action history for reports.
- `profile_blocks` — bilateral visibility exclusion used by profile access and matching.

## Important invariants

- A profile references `auth.users` and receives a deterministic handle from the auth-user trigger when created.
- A pod automatically receives an owner membership after creation.
- Active membership cannot exceed a pod's `max_members` value.
- A focus session with a `pod_id` requires an active membership for its owner.
- A completed focus session has an end time; the trigger derives `actual_seconds` from the timestamps.
- Only one primary language preference is allowed per profile.
- Friendship pairs are unique in either direction through a functional unique index.
- A report must identify exactly one target.
- RLS is enabled on every application table. Service-role administration is intentionally outside the mobile client.
- A custom goal belongs to one profile, and only one custom goal per profile can be marked primary.
- Pod messages require an active pod membership and are limited to 2,000 characters.

## Seed data policy

Seed rows are stable taxonomy data with human-readable slugs, names, descriptions, and ordering. They use `ON CONFLICT` updates so local resets are repeatable. No seed row contains an email address, password, access token, API key, or production identifier.

## Applying changes

From `backend/`:

```bash
supabase db reset       # local migrations plus seed.sql
supabase test db        # database checks when the CLI is installed
supabase db push        # linked hosted project after review
```

Treat schema changes as forward migrations. If a future change needs data backfill, document the backfill and its rollback considerations in the migration comment and in this page.

# PunkPod Supabase backend

This directory is the backend workstream for the separate native Flutter Android/iOS project. It contains no production credentials.

## Layout

- `supabase/config.toml` — local Supabase CLI configuration.
- `supabase/migrations/` — ordered schema, trigger, index, RLS, onboarding-preference, conversation, and Realtime migrations.
- `supabase/seed.sql` — repeatable, non-user reference data only.
- `supabase/functions/matching/` — authenticated, read-only match suggestions plus a local Deno config.
- `supabase/functions/session-summary/` — authenticated deterministic focus-session summaries plus a local Deno config.

## Local commands

Run these from `backend/` so the CLI can find `supabase/config.toml`:

```bash
supabase start
supabase db reset
supabase test db
supabase functions serve matching
supabase functions serve session-summary
```

`supabase start` and local Edge Function serving require the Supabase CLI and a Docker-compatible runtime. Those tools may not be installed in every checkout.

## Hosted project commands

After creating a Supabase project and authenticating with the CLI, set the project reference locally (or use the ignored environment file):

```bash
supabase link --project-ref "$SUPABASE_PROJECT_REF"
supabase db push
supabase functions deploy matching
supabase functions deploy session-summary
```

Review and test migrations locally before pushing. The functions are configured with JWT verification in `config.toml` and deliberately do not use a service-role key.

## Environment policy

Supabase injects its own URL and API keys into Edge Functions. A future integration that needs a third-party secret must store it in Supabase project secrets or an ignored local `supabase/functions/.env`; never place it in a migration, seed, mobile bundle, or committed documentation.

# Backend setup

## Local development

The backend is a Supabase CLI project under `backend/supabase/`. Run commands from `backend/`:

```bash
supabase start
supabase db reset
supabase status
supabase functions serve matching
supabase functions serve session-summary
```

Local commands require the Supabase CLI and a Docker-compatible runtime. The app repository may be checked out on a machine where those tools are not available; in that case use the static checks in [`TESTING.md`](TESTING.md) and install the required tools before attempting a local database reset.

`db reset` applies all ordered migrations and then the repeatable `seed.sql`. The seed contains only taxonomy/reference rows.

## Hosted project

1. Create a Supabase project dedicated to PunkPod Mobile v1.
2. Authenticate the CLI and link from `backend/`:

   ```bash
   supabase login
   supabase link --project-ref "$SUPABASE_PROJECT_REF"
   ```

3. Review the migration diff and apply it:

   ```bash
   supabase db push
   ```

4. Deploy the authenticated functions:

   ```bash
   supabase functions deploy matching
   supabase functions deploy session-summary
   ```

5. Confirm function JWT verification and project auth redirect URLs in the Supabase dashboard before sharing a build.

Do not use a production project for local reset testing. Keep the project reference in an ignored environment file or shell environment; it is not a secret, but committing environment-specific configuration creates avoidable coupling.

## Function environment

The functions read `SUPABASE_URL` and a public/publishable or legacy anon key from the platform-provided environment. They do not need a service-role key for their current user-scoped queries. If a future function needs privileged work, add a narrowly scoped server-side function and configure its secret through Supabase project secrets; do not copy that secret into this repository or the mobile app.

## API verification

After local start, obtain a local user access token through the chosen auth flow, then call the function with:

```bash
curl -i -X POST http://127.0.0.1:54321/functions/v1/matching \
  -H "apikey: $SUPABASE_PUBLISHABLE_KEY" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  --data '{"limit":5}'

curl -i -X POST http://127.0.0.1:54321/functions/v1/session-summary \
  -H "apikey: $SUPABASE_PUBLISHABLE_KEY" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  --data '{"sessionId":"00000000-0000-0000-0000-000000000000"}'
```

The example UUID intentionally does not identify a real record. A successful summary test requires a session created by the authenticated user.

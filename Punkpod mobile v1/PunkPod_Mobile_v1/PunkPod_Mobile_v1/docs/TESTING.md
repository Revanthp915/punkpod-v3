# Testing and verification

## Checks that do not require platform tooling

From the repository root, run a static validation script or equivalent checks:

```bash
python - <<'PY'
from pathlib import Path
import re
import tomllib

root = Path('.')
config = tomllib.loads((root / 'backend/supabase/config.toml').read_text())
migrations = sorted((root / 'backend/supabase/migrations').glob('*.sql'))
assert config['project_id'] == 'punkpod-mobile'
assert [int(re.match(r'(\d+)_', p.name).group(1)) for p in migrations] == list(range(1, len(migrations) + 1))
required = ('profiles', 'study_categories', 'study_goals', 'languages', 'pods',
            'pod_memberships', 'focus_sessions', 'friendships', 'notifications',
            'reports', 'profile_blocks', 'profile_custom_goals', 'pod_messages')
text = '\n'.join(p.read_text() for p in migrations)
for name in required:
    assert f'create table public.{name}' in text
assert 'enable row level security' in text.lower()
assert 'SUPABASE_SERVICE_ROLE_KEY' not in text
print(f'validated {len(migrations)} ordered migrations and config.toml')
PY
```

Also check that the root environment template contains placeholders only and that `mobile/` has the native Dart/Android/iOS sources and no generated build output is committed.

## Checks requiring Supabase tooling

When the Supabase CLI and Docker-compatible runtime are available, run from `backend/`:

```bash
supabase start
supabase db reset
supabase test db
supabase functions serve matching
supabase functions serve session-summary
```

Add an authenticated local user and exercise the RLS paths before treating the backend as integration-tested. At minimum, cover profile creation, public/private visibility, goal and language preferences, pod capacity, session ownership, friendship transitions, notifications, report creation, moderator-only actions, and blocks.

## Checks requiring Flutter and native SDKs

When the `mobile/` client exists:

```bash
flutter pub get
flutter analyze
flutter test
flutter test integration_test
flutter build apk --debug
flutter build ipa --no-codesign
```

The last two commands require the relevant Android or Apple toolchains. Run platform builds on supported hosts and record the exact Flutter, Android SDK, Xcode, and CocoaPods versions.

## Demo-mode test rule

A demo-mode test must assert both visible labelling and non-persistence. A mock success message is not evidence that Supabase wrote data. Production-mode tests should assert the authenticated response and then read the row back through an RLS-protected client.

## Current scaffold limitation

This checkout may not have the Supabase CLI, Docker, Flutter, Android SDK, Xcode, or CocoaPods. If a command is unavailable, report it as not run; do not describe the backend as locally migrated or the mobile client as built.

# PunkPod Mobile v1

PunkPod Mobile v1 is a **separate native Flutter application** with genuine Android and iOS targets. It is not a website, PWA, or web wrapper. The existing PunkPod website was inspected and left untouched.

## What is implemented

- Shared Flutter/Dart client in `mobile/lib/` with Material 3, Riverpod, GoRouter, secure storage, local preferences, and an explicit Supabase repository boundary.
- Android project in `mobile/android/` and iOS/Xcode project in `mobile/ios/`.
- Splash, language-first onboarding, email magic-link auth flow, home dashboard, pod discovery, study room timer, friends, notifications, profile/settings, and labelled local demo mode.
- English, Telugu, Hindi, Malayalam, Kannada, and Tamil essential UI strings. The UI language is selected separately from study-language preferences.
- Supabase Auth, PostgreSQL, RLS, Realtime publication setup, matching and session-summary Edge Function scaffolds, pod conversations, moderation reports, and custom study goals.
- Original PunkPod branding using midnight ink, cream, lime, coral, sky, and violet tokens. No franchise artwork or anime assets are used.

## Safe project boundary

This project lives in the `Punkpod mobile v1/PunkPod_Mobile_v1/PunkPod_Mobile_v1` folder of the repository:

```text
Punkpod mobile v1/PunkPod_Mobile_v1/PunkPod_Mobile_v1/
```

Do not run generators over the existing website. Build outputs belong in ignored Flutter build folders or the separate `artifacts/android/` and `artifacts/ios/` directories when release packaging is authorized.

## Demo mode

When no Supabase values are supplied, the mobile client uses an in-memory `DemoPunkPodRepository` and shows a visible **Demo mode** banner. Demo interactions are useful for previewing navigation, pod joins, friends, notifications, and the timer, but they are not backend writes and are not durable account data.

Run the demo client with: 

```bash
cd mobile
flutter pub get
flutter run
```

## Supabase-backed client

Use only a public/publishable client key in the mobile bundle. Never use a service-role key in Flutter, Android resources, iOS plist files, or source control.

```bash
cd mobile
flutter run \
  --dart-define=SUPABASE_URL=https://YOUR_PROJECT.supabase.co \
  --dart-define=SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_OR_PUBLISHABLE_KEY
```

The current email flow sends a Supabase magic link and deliberately does not claim that the user is signed in until the callback/session handling is completed on a configured device. Configure the `punkpod://auth-callback` scheme and verify the returned session before enabling production onboarding.

Copy `.env.example` for variable names only. It contains placeholders, not credentials.

## Backend quick start

The Supabase project is under `backend/supabase/`:

```bash
cd backend
supabase start
supabase db reset
supabase functions serve matching
supabase functions serve session-summary
```

The backend includes reference categories for school/college, degrees, engineering, medical studies, commerce/CA, government examinations, competitive examinations, skill development, professional certifications, and other custom goals. The seeded interface/study languages are Telugu, Hindi, Malayalam, Kannada, Tamil, and English.

Local backend commands require the Supabase CLI and Docker. Hosted deployment, external accounts, app-store publishing, signing, and paid services are intentionally not performed by this project.

## Verification

From `mobile/`:

```bash
flutter analyze
flutter test
flutter test integration_test/app_flow_test.dart
flutter build apk --debug
flutter build ipa --no-codesign
```

The first three are source/test checks. Android build requires the Android SDK/Gradle toolchain. iOS build requires macOS, Xcode, and CocoaPods. Record any unavailable tool as a setup gap; do not call an unrun build passed.

See:

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- [`docs/DATABASE.md`](docs/DATABASE.md)
- [`docs/SECURITY.md`](docs/SECURITY.md)
- [`docs/SETUP_ANDROID.md`](docs/SETUP_ANDROID.md)
- [`docs/SETUP_IOS.md`](docs/SETUP_IOS.md)
- [`docs/BACKEND_SETUP.md`](docs/BACKEND_SETUP.md)
- [`docs/TESTING.md`](docs/TESTING.md)
- [`design/brand_guidelines.md`](design/brand_guidelines.md)
- [`design/screen_inventory.md`](design/screen_inventory.md)

# Android and iOS setup

This is a setup checklist for the separate native Flutter client. The current checkout may not have Flutter, Android SDK tooling, Xcode, or CocoaPods installed, and the `mobile/` directory contains the native Flutter client and the backend is kept in a separate sibling tree.

## Prerequisites

Use Flutter 3.47.x or a later compatible stable release, plus the platform SDK versions approved by the team. Verify locally with:

```bash
flutter --version
dart --version
flutter doctor -v
```

For Android, install Android Studio, an Android SDK/API level approved for the app, an emulator or device, and accepted SDK licenses. For iOS, use macOS with Xcode, a simulator or device, a signing team, and CocoaPods as required by the Flutter plugins.

If any command is unavailable, record it as an environment prerequisite rather than changing the backend to compensate.

## Create or connect the Flutter app

For a fresh checkout or to compare the platform files with Flutter defaults:

```bash
flutter create --org com.example --platforms android,ios mobile
cd mobile
flutter pub add supabase_flutter
```

Do not run `flutter create` over the existing client without reviewing its files; it can overwrite native configuration and shared Dart code. The backend does not require the client to be generated in order to validate migrations and docs.

## Supabase client configuration

Provide the client with:

- `SUPABASE_URL` — the local or hosted project URL.
- `SUPABASE_PUBLISHABLE_KEY` or the legacy anon key — public client key only.
- `PUNKPOD_DEMO_MODE` — an explicit UI flag. When true, show **DEMO MODE** and keep data in memory.

Use `--dart-define` or the team's approved build configuration. Do not commit a real `.env` file or secret key. The root `.env.example` contains placeholders only.

## Android checklist

1. Set the final `applicationId` in the Android app and mirror it in the environment/config used by the client.
2. Register the Android package with Supabase Auth if an OAuth provider or deep link is introduced.
3. Configure a release keystore outside git; keep signing files ignored.
4. Test emulator and physical-device networking against the selected local/hosted Supabase URL.
5. Verify auth callback handling and notification permission behavior on the minimum supported Android version.

## iOS checklist

1. Set the final bundle identifier and signing team in Xcode.
2. Add the Supabase auth callback URL scheme only when the chosen auth flow needs it.
3. Keep provisioning profiles, certificates, and private keys outside git.
4. Test simulator and physical-device networking against the selected Supabase URL.
5. Verify auth callback handling, notification permission prompts, and background behavior on supported iOS versions.

## Platform acceptance checks

- A new account can authenticate and receive a profile row.
- A profile can select seeded categories/goals and language preferences.
- A user can join a discoverable pod without exceeding capacity.
- A focus session can be created, completed, and summarized.
- A blocked profile does not appear in matching or public profile results.
- Demo mode remains visibly labelled and does not write to Supabase.

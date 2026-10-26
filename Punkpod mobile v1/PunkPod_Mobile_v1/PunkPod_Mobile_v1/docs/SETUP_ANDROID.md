# Android setup

PunkPod Mobile v1 keeps Android-specific files under `mobile/android/`. This checkout contains the Gradle project, Kotlin launcher activity, manifest, theme, and original PunkPod launcher resources.

## Local prerequisites

1. Install Flutter, Android Studio, an Android SDK, and an emulator or device.
2. Run `flutter doctor -v` and accept the required SDK licenses.
3. From `mobile/`, run `flutter pub get` and `flutter analyze`.
4. Run `flutter run --dart-define=SUPABASE_URL=... --dart-define=SUPABASE_ANON_KEY=...` for a backend build, or omit defines for labelled demo mode.

## Release requirements

Set the final `applicationId`, create a release keystore outside git, and configure signing through a local Gradle properties file or CI secret store. The checked-in release configuration uses the debug signing config only as a development placeholder; it is not an app-store signing setup.

Register any final Android package/deep-link settings with the Supabase Auth project only after the callback flow is verified. Do not commit keystores, signing passwords, or production keys.

For the shared client architecture and Supabase setup, read [`ARCHITECTURE.md`](ARCHITECTURE.md), [`SETUP_ANDROID_IOS.md`](SETUP_ANDROID_IOS.md), and [`BACKEND_SETUP.md`](BACKEND_SETUP.md).

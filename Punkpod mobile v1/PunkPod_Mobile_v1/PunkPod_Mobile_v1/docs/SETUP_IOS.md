# iOS setup

PunkPod Mobile v1 keeps iOS/Xcode files under `mobile/ios/`. This checkout contains the Runner target, Swift AppDelegate, launch screen, asset catalog, Podfile, and Xcode scheme.

## Local prerequisites

1. Use macOS with Xcode, an iOS simulator or device, and CocoaPods.
2. Run `flutter doctor -v` and open `mobile/ios/Runner.xcworkspace` after `flutter pub get` and `pod install`.
3. Set the final bundle identifier and development team in Xcode.
4. Run `flutter run --dart-define=SUPABASE_URL=... --dart-define=SUPABASE_ANON_KEY=...` for a backend build, or omit defines for labelled demo mode.

## Release requirements

Configure provisioning profiles, certificates, and the App Store signing team outside git. Add the `punkpod://auth-callback` URL scheme only when the Supabase email-link callback has been tested on a real simulator/device. Never commit private keys, profiles, or signing credentials.

The current Linux workspace cannot run Xcode or CocoaPods builds. Treat `flutter build ipa --no-codesign` as a macOS verification step, not as a completed check here.

For shared platform notes, read [`ARCHITECTURE.md`](ARCHITECTURE.md), [`SETUP_ANDROID_IOS.md`](SETUP_ANDROID_IOS.md), and [`BACKEND_SETUP.md`](BACKEND_SETUP.md).

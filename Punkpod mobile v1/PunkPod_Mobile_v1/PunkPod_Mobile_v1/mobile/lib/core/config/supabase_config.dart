/// Reads `SUPABASE_URL` and `SUPABASE_ANON_KEY` from `--dart-define`.
/// Missing values intentionally keep the app in labelled local demo mode.
class SupabaseConfig {
  const SupabaseConfig({this.url, this.anonKey});

  final String? url;
  final String? anonKey;

  bool get isConfigured =>
      url != null && url!.isNotEmpty && anonKey != null && anonKey!.isNotEmpty;

  static const demoMode =
      bool.fromEnvironment('PUNKPOD_DEMO_MODE', defaultValue: false);

  factory SupabaseConfig.fromEnvironment() {
    const url = String.fromEnvironment('SUPABASE_URL');
    const anonKey = String.fromEnvironment('SUPABASE_ANON_KEY');
    const publishableKey = String.fromEnvironment('SUPABASE_PUBLISHABLE_KEY');
    return SupabaseConfig(
      url: url,
      anonKey: anonKey.isNotEmpty ? anonKey : publishableKey,
    );
  }
}

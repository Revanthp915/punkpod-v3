import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'app.dart';
import 'core/config/supabase_config.dart';
import 'core/storage/app_storage.dart';
import 'data/repositories/punkpod_repository.dart';
import 'providers/app_providers.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  final config = SupabaseConfig.fromEnvironment();
  PunkPodRepository repository;

  if (config.isConfigured && !SupabaseConfig.demoMode) {
    try {
      await Supabase.initialize(
          url: config.url!, publishableKey: config.anonKey!);
      repository = SupabasePunkPodRepository(Supabase.instance.client);
    } catch (_) {
      repository = DemoPunkPodRepository();
    }
  } else {
    repository = DemoPunkPodRepository();
  }

  final storage = await AppStorage.create();

  runApp(
    ProviderScope(
      overrides: [
        appStorageProvider.overrideWithValue(storage),
        punkPodRepositoryProvider.overrideWithValue(repository),
      ],
      child: const PunkPodApp(),
    ),
  );
}

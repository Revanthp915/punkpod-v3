import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'core/localization/app_localizations.dart';
import 'l10n/generated_localizations.dart';
import 'core/theme/app_theme.dart';
import 'providers/app_providers.dart';
import 'router/app_router.dart';

class PunkPodApp extends ConsumerWidget {
  const PunkPodApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return MaterialApp.router(
      title: 'PunkPod',
      debugShowCheckedModeBanner: false,
      theme: PunkPodTheme.light(),
      locale: Locale(ref
          .watch(appControllerProvider.select((state) => state.language.code))),
      supportedLocales: [
        for (final language in AppLanguage.values) Locale(language.code),
      ],
      localizationsDelegates: const [
        ...PunkPodGeneratedLocalizations.localizationsDelegates,
        PunkPodLocalizationsDelegate(),
      ],
      routerConfig: ref.watch(appRouterProvider),
    );
  }
}

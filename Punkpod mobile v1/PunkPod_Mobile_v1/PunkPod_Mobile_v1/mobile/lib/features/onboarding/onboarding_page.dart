import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/localization/app_localizations.dart';
import '../../core/theme/app_tokens.dart';
import '../../providers/app_providers.dart';
import '../shared/brand_mark.dart';
import '../shared/demo_mode_banner.dart';

class OnboardingPage extends ConsumerWidget {
  const OnboardingPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(appControllerProvider);
    final localizations = ref.watch(appLocalizationsProvider);
    final controller = ref.read(appControllerProvider.notifier);

    return Scaffold(
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(24, 28, 24, 24),
          children: [
            const PunkPodMark(),
            const SizedBox(height: 42),
            Container(
              padding: const EdgeInsets.all(22),
              decoration: BoxDecoration(
                color: PunkPodColors.lime,
                borderRadius: BorderRadius.circular(30),
              ),
              child: const Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(Icons.graphic_eq_rounded,
                      size: 36, color: PunkPodColors.ink),
                  SizedBox(height: 36),
                  Text(
                    'Your people.\nYour pace.\nYour pod.',
                    style: TextStyle(
                      fontSize: 34,
                      height: 1.02,
                      fontWeight: FontWeight.w900,
                      letterSpacing: -1.5,
                      color: PunkPodColors.ink,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 25),
            Text(localizations.onboardingTitle,
                style: Theme.of(context).textTheme.headlineSmall),
            const SizedBox(height: 8),
            Text(localizations.onboardingBody),
            const SizedBox(height: 26),
            Text(localizations.chooseLanguage,
                style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: 12),
            ...AppLanguage.values.map(
              (language) => Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: _LanguageChoice(
                  language: language,
                  selected: state.language == language,
                  onTap: () => controller.selectLanguage(language),
                ),
              ),
            ),
            const SizedBox(height: 18),
            if (state.isDemoMode) ...[
              DemoModeBanner(localizations: localizations),
              const SizedBox(height: 18),
            ],
            FilledButton(
              onPressed: () {
                context.go('/onboarding/details');
              },
              child: Text(localizations.continueLabel),
            ),
          ],
        ),
      ),
    );
  }
}

class _LanguageChoice extends StatelessWidget {
  const _LanguageChoice({
    required this.language,
    required this.selected,
    required this.onTap,
  });

  final AppLanguage language;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: selected ? PunkPodColors.ink : PunkPodColors.white,
      borderRadius: BorderRadius.circular(18),
      child: InkWell(
        borderRadius: BorderRadius.circular(18),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 13),
          child: Row(
            children: [
              Expanded(
                child: Text(
                  language.nativeName,
                  style: TextStyle(
                    color: selected ? PunkPodColors.cream : PunkPodColors.ink,
                    fontWeight: FontWeight.w700,
                    fontSize: 16,
                  ),
                ),
              ),
              Icon(
                selected ? Icons.check_circle_rounded : Icons.circle_outlined,
                color: selected ? PunkPodColors.lime : PunkPodColors.mutedInk,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

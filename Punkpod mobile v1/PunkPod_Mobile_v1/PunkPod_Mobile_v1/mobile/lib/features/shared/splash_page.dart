import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/theme/app_tokens.dart';
import '../../providers/app_providers.dart';
import 'brand_mark.dart';

class SplashPage extends ConsumerStatefulWidget {
  const SplashPage({super.key});

  @override
  ConsumerState<SplashPage> createState() => _SplashPageState();
}

class _SplashPageState extends ConsumerState<SplashPage> {
  @override
  void initState() {
    super.initState();
    unawaited(_routeAfterSplash());
  }

  Future<void> _routeAfterSplash() async {
    await Future<void>.delayed(const Duration(milliseconds: 900));
    if (!mounted) return;
    final appState = ref.read(appControllerProvider);
    if (!appState.onboardingComplete) {
      context.go('/onboarding');
    } else if (!appState.isAuthenticated) {
      context.go('/auth');
    } else {
      context.go('/home');
    }
  }

  @override
  Widget build(BuildContext context) {
    final localizations = ref.watch(appLocalizationsProvider);
    return Scaffold(
      backgroundColor: PunkPodColors.ink,
      body: Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            const PunkPodMark(),
            const SizedBox(height: 24),
            Text(
              localizations.tagline,
              style: const TextStyle(color: PunkPodColors.cream, fontSize: 16),
            ),
            const SizedBox(height: 44),
            const SizedBox(
              width: 34,
              height: 34,
              child: CircularProgressIndicator(
                strokeWidth: 3,
                color: PunkPodColors.lime,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/theme/app_tokens.dart';
import '../../providers/app_providers.dart';
import 'brand_mark.dart';

class AppNavigationShell extends ConsumerWidget {
  const AppNavigationShell({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final localizations = ref.watch(appLocalizationsProvider);
    final location = GoRouterState.of(context).uri.path;
    final selectedIndex = _selectedIndex(location);

    return Scaffold(
      body: child,
      bottomNavigationBar: NavigationBar(
        selectedIndex: selectedIndex,
        onDestinationSelected: (index) {
          final destinations = [
            '/home',
            '/pods',
            '/matching',
            '/friends',
            '/profile'
          ];
          context.go(destinations[index]);
        },
        destinations: [
          NavigationDestination(
            icon: const Icon(Icons.space_dashboard_outlined),
            selectedIcon: const Icon(Icons.space_dashboard_rounded),
            label: localizations.homeTitle,
          ),
          NavigationDestination(
            icon: const Icon(Icons.hub_outlined),
            selectedIcon: const Icon(Icons.hub_rounded),
            label: localizations.pods,
          ),
          NavigationDestination(
            icon: const Icon(Icons.auto_awesome_outlined),
            selectedIcon: const Icon(Icons.auto_awesome_rounded),
            label: localizations.matching,
          ),
          NavigationDestination(
            icon: const Icon(Icons.people_outline_rounded),
            selectedIcon: const Icon(Icons.people_rounded),
            label: localizations.friends,
          ),
          NavigationDestination(
            icon: const Icon(Icons.person_outline_rounded),
            selectedIcon: const Icon(Icons.person_rounded),
            label: localizations.profile,
          ),
        ],
      ),
    );
  }

  int _selectedIndex(String location) {
    if (location.startsWith('/pods')) return 1;
    if (location.startsWith('/matching')) return 2;
    if (location.startsWith('/friends')) return 3;
    if (location.startsWith('/profile')) return 4;
    return 0;
  }
}

class PunkPodAppBarTitle extends StatelessWidget {
  const PunkPodAppBarTitle({super.key});

  @override
  Widget build(BuildContext context) {
    return const PunkPodMark(compact: true);
  }
}

class UnreadDot extends StatelessWidget {
  const UnreadDot({super.key});

  @override
  Widget build(BuildContext context) {
    return Positioned(
      right: 7,
      top: 7,
      child: Container(
        width: 8,
        height: 8,
        decoration: const BoxDecoration(
          color: PunkPodColors.coral,
          shape: BoxShape.circle,
        ),
      ),
    );
  }
}

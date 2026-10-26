import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/localization/app_localizations.dart';
import '../../core/theme/app_tokens.dart';
import '../../providers/app_providers.dart';
import '../shared/app_navigation_shell.dart';
import '../shared/demo_mode_banner.dart';
import '../shared/metric_tile.dart';
import '../shared/pod_card.dart';
import '../shared/section_title.dart';

class HomePage extends ConsumerWidget {
  const HomePage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(appControllerProvider);
    final localizations = ref.watch(appLocalizationsProvider);
    final workspace = state.workspace;
    final dashboard = workspace.dashboard;
    final unreadCount =
        workspace.notifications.where((item) => !item.isRead).length;
    final firstName = workspace.profile.displayName.split(' ').first;

    return Scaffold(
      appBar: AppBar(
        title: const PunkPodAppBarTitle(),
        actions: [
          Stack(
            children: [
              IconButton(
                tooltip: localizations.notifications,
                onPressed: () => context.push('/notifications'),
                icon: const Icon(Icons.notifications_none_rounded),
              ),
              if (unreadCount > 0) const UnreadDot(),
            ],
          ),
          const SizedBox(width: 6),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 28),
        children: [
          Text(
            '${localizations.welcomeBack}, $firstName',
            style: Theme.of(context).textTheme.headlineSmall,
          ),
          const SizedBox(height: 4),
          Text(localizations.dashboardSubtitle),
          const SizedBox(height: 18),
          if (state.isDemoMode) ...[
            DemoModeBanner(localizations: localizations),
            const SizedBox(height: 18),
          ],
          SizedBox(
            height: 154,
            child: ListView(
              scrollDirection: Axis.horizontal,
              children: [
                MetricTile(
                  label: localizations.focusMinutes,
                  value: '${dashboard.focusMinutesToday}m',
                  icon: Icons.timer_outlined,
                  color: PunkPodColors.lime,
                ),
                const SizedBox(width: 12),
                MetricTile(
                  label: localizations.currentStreak,
                  value: '${dashboard.streakDays}',
                  icon: Icons.local_fire_department_outlined,
                  color: PunkPodColors.coral,
                ),
                const SizedBox(width: 12),
                MetricTile(
                  label: localizations.points,
                  value: '${dashboard.points}',
                  icon: Icons.stars_outlined,
                  color: PunkPodColors.sky,
                ),
              ],
            ),
          ),
          const SizedBox(height: 20),
          _FocusCallout(
            localizations: localizations,
            completedMinutes: dashboard.focusMinutesToday,
            goalMinutes: dashboard.dailyGoalMinutes,
            onOpen: () => context.push('/study-room'),
          ),
          const SizedBox(height: 28),
          SectionTitle(
            title: localizations.findYourPod,
            actionLabel: localizations.pods,
            onAction: () => context.go('/pods'),
          ),
          const SizedBox(height: 12),
          SizedBox(
            height: 360,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: workspace.pods.take(3).length,
              separatorBuilder: (_, __) => const SizedBox(width: 12),
              itemBuilder: (context, index) {
                final pod = workspace.pods[index];
                return PodCard(
                  pod: pod,
                  compact: true,
                  localizations: localizations,
                  onToggle: () => ref
                      .read(appControllerProvider.notifier)
                      .togglePod(pod.id),
                );
              },
            ),
          ),
          const SizedBox(height: 22),
          _QuickLink(
            icon: Icons.people_alt_outlined,
            title: localizations.friends,
            subtitle: 'See who is in a focus round right now.',
            color: PunkPodColors.violet,
            onTap: () => context.go('/friends'),
          ),
        ],
      ),
    );
  }
}

class _FocusCallout extends StatelessWidget {
  const _FocusCallout({
    required this.localizations,
    required this.completedMinutes,
    required this.goalMinutes,
    required this.onOpen,
  });

  final AppLocalizations localizations;
  final int completedMinutes;
  final int goalMinutes;
  final VoidCallback onOpen;

  @override
  Widget build(BuildContext context) {
    final progress =
        (completedMinutes / goalMinutes).clamp(0.0, 1.0).toDouble();
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: PunkPodColors.ink,
        borderRadius: BorderRadius.circular(28),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Icon(Icons.center_focus_strong_rounded,
                  color: PunkPodColors.lime),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  localizations.studyRoom,
                  style: const TextStyle(
                      color: PunkPodColors.cream, fontWeight: FontWeight.w800),
                ),
              ),
              Text(
                '$completedMinutes/$goalMinutes min',
                style: const TextStyle(
                    color: PunkPodColors.lime, fontWeight: FontWeight.w700),
              ),
            ],
          ),
          const SizedBox(height: 15),
          ClipRRect(
            borderRadius: BorderRadius.circular(99),
            child: LinearProgressIndicator(
              value: progress,
              minHeight: 9,
              backgroundColor: PunkPodColors.white.withValues(alpha: 0.16),
              color: PunkPodColors.lime,
            ),
          ),
          const SizedBox(height: 15),
          Row(
            children: [
              Expanded(
                child: Text(
                  'A focused round is waiting for you.',
                  style: TextStyle(
                      color: PunkPodColors.cream.withValues(alpha: 0.76)),
                ),
              ),
              FilledButton(
                onPressed: onOpen,
                style: FilledButton.styleFrom(
                  backgroundColor: PunkPodColors.lime,
                  foregroundColor: PunkPodColors.ink,
                  padding:
                      const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                ),
                child: Text(localizations.startFocus),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _QuickLink extends StatelessWidget {
  const _QuickLink({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.color,
    required this.onTap,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final Color color;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      borderRadius: BorderRadius.circular(22),
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: PunkPodColors.white,
          borderRadius: BorderRadius.circular(22),
        ),
        child: Row(
          children: [
            Container(
              width: 42,
              height: 42,
              decoration: BoxDecoration(
                  color: color, borderRadius: BorderRadius.circular(14)),
              child: Icon(icon, color: PunkPodColors.ink),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: Theme.of(context).textTheme.titleMedium),
                  const SizedBox(height: 3),
                  Text(subtitle, style: Theme.of(context).textTheme.bodySmall),
                ],
              ),
            ),
            const Icon(Icons.arrow_forward_rounded),
          ],
        ),
      ),
    );
  }
}

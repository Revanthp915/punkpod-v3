import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/theme/app_tokens.dart';
import '../../providers/app_providers.dart';

class StudyRoomPage extends ConsumerWidget {
  const StudyRoomPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(appControllerProvider);
    final localizations = ref.watch(appLocalizationsProvider);
    final focus = state.focus;
    final totalSeconds = focus.isBreak ? 5 * 60 : 25 * 60;
    final progress = (1 - (focus.remaining.inSeconds / totalSeconds))
        .clamp(0.0, 1.0)
        .toDouble();
    final isComplete = focus.remaining == Duration.zero;
    final primaryLabel = focus.isRunning
        ? localizations.pause
        : (isComplete && !focus.isBreak
            ? localizations.startBreak
            : (focus.remaining.inSeconds < totalSeconds
                ? localizations.resume
                : localizations.startFocus));

    return Scaffold(
      appBar: AppBar(title: Text(localizations.studyRoom)),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 28),
        children: [
          Container(
            padding: const EdgeInsets.all(22),
            decoration: BoxDecoration(
              color: focus.isBreak ? PunkPodColors.sky : PunkPodColors.ink,
              borderRadius: BorderRadius.circular(30),
            ),
            child: Column(
              children: [
                Row(
                  children: [
                    Icon(
                      focus.isBreak
                          ? Icons.coffee_rounded
                          : Icons.center_focus_strong_rounded,
                      color: focus.isBreak
                          ? PunkPodColors.ink
                          : PunkPodColors.lime,
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        focus.isBreak
                            ? localizations.breakSession
                            : localizations.focusSession,
                        style: TextStyle(
                          color: focus.isBreak
                              ? PunkPodColors.ink
                              : PunkPodColors.cream,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ),
                    if (focus.isRunning)
                      Container(
                        padding: const EdgeInsets.symmetric(
                            horizontal: 10, vertical: 6),
                        decoration: BoxDecoration(
                          color: focus.isBreak
                              ? PunkPodColors.ink
                              : PunkPodColors.lime,
                          borderRadius: BorderRadius.circular(99),
                        ),
                        child: Text(
                          'LIVE',
                          style: TextStyle(
                            color: focus.isBreak
                                ? PunkPodColors.cream
                                : PunkPodColors.ink,
                            fontSize: 11,
                            fontWeight: FontWeight.w900,
                            letterSpacing: 1,
                          ),
                        ),
                      ),
                  ],
                ),
                const SizedBox(height: 42),
                Text(
                  _formatDuration(focus.remaining),
                  style: TextStyle(
                    color:
                        focus.isBreak ? PunkPodColors.ink : PunkPodColors.cream,
                    fontSize: 64,
                    height: 0.95,
                    fontWeight: FontWeight.w900,
                    letterSpacing: -2,
                  ),
                ),
                const SizedBox(height: 26),
                ClipRRect(
                  borderRadius: BorderRadius.circular(99),
                  child: LinearProgressIndicator(
                    value: progress,
                    minHeight: 10,
                    backgroundColor: (focus.isBreak
                            ? PunkPodColors.ink
                            : PunkPodColors.white)
                        .withValues(alpha: 0.16),
                    color:
                        focus.isBreak ? PunkPodColors.ink : PunkPodColors.lime,
                  ),
                ),
                const SizedBox(height: 24),
                if (isComplete && !focus.isBreak)
                  Text(
                    localizations.focusComplete,
                    style: const TextStyle(
                      color: PunkPodColors.cream,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: FilledButton.icon(
                        onPressed: isComplete && focus.isBreak
                            ? null
                            : () {
                                final controller =
                                    ref.read(appControllerProvider.notifier);
                                if (focus.isRunning) {
                                  controller.pauseFocus();
                                } else if (isComplete && !focus.isBreak) {
                                  controller.startBreak();
                                } else {
                                  controller.startFocus();
                                }
                              },
                        style: FilledButton.styleFrom(
                          backgroundColor: focus.isBreak
                              ? PunkPodColors.ink
                              : PunkPodColors.lime,
                          foregroundColor: focus.isBreak
                              ? PunkPodColors.cream
                              : PunkPodColors.ink,
                        ),
                        icon: Icon(
                          focus.isRunning
                              ? Icons.pause_rounded
                              : Icons.play_arrow_rounded,
                        ),
                        label: Text(primaryLabel),
                      ),
                    ),
                    const SizedBox(width: 10),
                    IconButton.filledTonal(
                      tooltip: localizations.reset,
                      onPressed: () =>
                          ref.read(appControllerProvider.notifier).resetFocus(),
                      icon: const Icon(Icons.refresh_rounded),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 20),
          if (isComplete && !focus.isBreak)
            Container(
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(
                color: PunkPodColors.lime.withValues(alpha: 0.45),
                borderRadius: BorderRadius.circular(22),
              ),
              child: Row(
                children: [
                  const Icon(Icons.wb_sunny_outlined),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Text(
                      localizations.takeABreak,
                      style: const TextStyle(fontWeight: FontWeight.w700),
                    ),
                  ),
                ],
              ),
            ),
          const SizedBox(height: 20),
          Text('Room rituals', style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: 10),
          const _RitualTile(
            icon: Icons.phone_iphone_rounded,
            title: 'Set the room',
            body:
                'Silence notifications and keep one clear intention for this round.',
            color: PunkPodColors.violet,
          ),
          const SizedBox(height: 10),
          const _RitualTile(
            icon: Icons.emoji_objects_outlined,
            title: 'Leave a tiny note',
            body: 'Capture the next step before you close the room.',
            color: PunkPodColors.coral,
          ),
        ],
      ),
    );
  }

  String _formatDuration(Duration duration) {
    final minutes = duration.inMinutes.remainder(60).toString().padLeft(2, '0');
    final seconds = duration.inSeconds.remainder(60).toString().padLeft(2, '0');
    return '$minutes:$seconds';
  }
}

class _RitualTile extends StatelessWidget {
  const _RitualTile({
    required this.icon,
    required this.title,
    required this.body,
    required this.color,
  });

  final IconData icon;
  final String title;
  final String body;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: PunkPodColors.white,
        borderRadius: BorderRadius.circular(20),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 42,
            height: 42,
            decoration: BoxDecoration(
                color: color, borderRadius: BorderRadius.circular(14)),
            child: Icon(icon),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: Theme.of(context).textTheme.titleMedium),
                const SizedBox(height: 4),
                Text(body),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

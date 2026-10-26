import 'package:flutter/material.dart';

import '../../core/localization/app_localizations.dart';
import '../../core/theme/app_tokens.dart';
import '../../data/models/app_models.dart';

class PodCard extends StatelessWidget {
  const PodCard({
    super.key,
    required this.pod,
    required this.localizations,
    required this.onToggle,
    this.compact = false,
  });

  final StudyPod pod;
  final AppLocalizations localizations;
  final VoidCallback onToggle;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final accent = _accentColor(pod.accent);
    return Container(
      width: compact ? 286 : null,
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: PunkPodColors.white,
        borderRadius: BorderRadius.circular(24),
        border: Border.all(color: accent.withValues(alpha: 0.65)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Text(
                  pod.title,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: Theme.of(context).textTheme.titleMedium,
                ),
              ),
              Container(
                width: 12,
                height: 12,
                margin: const EdgeInsets.only(top: 4),
                decoration:
                    BoxDecoration(color: accent, shape: BoxShape.circle),
              ),
            ],
          ),
          const SizedBox(height: 5),
          Text(pod.course, style: Theme.of(context).textTheme.bodySmall),
          const SizedBox(height: 14),
          Text(
            pod.description,
            maxLines: compact ? 2 : 3,
            overflow: TextOverflow.ellipsis,
            style: Theme.of(context).textTheme.bodyMedium,
          ),
          const SizedBox(height: 14),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              _Pill(
                  icon: Icons.people_alt_outlined,
                  label: '${pod.members}/${pod.maxMembers}'),
              _Pill(icon: Icons.schedule_rounded, label: pod.nextSession),
              _Pill(icon: Icons.sell_outlined, label: pod.tag),
            ],
          ),
          const SizedBox(height: 16),
          SizedBox(
            width: double.infinity,
            child: pod.isJoined
                ? OutlinedButton.icon(
                    onPressed: onToggle,
                    icon: const Icon(Icons.check_rounded, size: 18),
                    label: Text(localizations.joined),
                  )
                : FilledButton.icon(
                    onPressed: onToggle,
                    style: FilledButton.styleFrom(
                      backgroundColor: accent,
                      foregroundColor: PunkPodColors.ink,
                    ),
                    icon: const Icon(Icons.add_rounded, size: 18),
                    label: Text(localizations.join),
                  ),
          ),
        ],
      ),
    );
  }

  Color _accentColor(PodAccent accent) => switch (accent) {
        PodAccent.lime => PunkPodColors.lime,
        PodAccent.coral => PunkPodColors.coral,
        PodAccent.sky => PunkPodColors.sky,
        PodAccent.violet => PunkPodColors.violet,
      };
}

class _Pill extends StatelessWidget {
  const _Pill({required this.icon, required this.label});

  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 6),
      decoration: BoxDecoration(
        color: PunkPodColors.cream,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 14, color: PunkPodColors.mutedInk),
          const SizedBox(width: 5),
          Text(label, style: Theme.of(context).textTheme.labelSmall),
        ],
      ),
    );
  }
}

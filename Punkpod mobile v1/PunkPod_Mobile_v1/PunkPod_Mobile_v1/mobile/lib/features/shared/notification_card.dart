import 'package:flutter/material.dart';

import '../../core/localization/app_localizations.dart';
import '../../core/theme/app_tokens.dart';
import '../../data/models/app_models.dart';

class NotificationCard extends StatelessWidget {
  const NotificationCard({
    super.key,
    required this.notification,
    required this.localizations,
    required this.onRead,
  });

  final AppNotification notification;
  final AppLocalizations localizations;
  final VoidCallback onRead;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: notification.isRead
            ? PunkPodColors.white
            : PunkPodColors.lime.withValues(alpha: 0.34),
        borderRadius: BorderRadius.circular(22),
        border: Border.all(
          color: notification.isRead ? PunkPodColors.mist : PunkPodColors.lime,
        ),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 42,
            height: 42,
            decoration: BoxDecoration(
              color: PunkPodColors.ink,
              borderRadius: BorderRadius.circular(14),
            ),
            child: Icon(_iconFor(notification.iconName),
                color: PunkPodColors.lime, size: 20),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Text(notification.title,
                          style: Theme.of(context).textTheme.titleMedium),
                    ),
                    const SizedBox(width: 8),
                    Text(notification.timeLabel,
                        style: Theme.of(context).textTheme.labelSmall),
                  ],
                ),
                const SizedBox(height: 5),
                Text(notification.body,
                    style: Theme.of(context).textTheme.bodyMedium),
                if (!notification.isRead) ...[
                  const SizedBox(height: 8),
                  Align(
                    alignment: Alignment.centerLeft,
                    child: TextButton(
                      onPressed: onRead,
                      style: TextButton.styleFrom(
                        foregroundColor: PunkPodColors.ink,
                        padding: EdgeInsets.zero,
                      ),
                      child: Text(localizations.markRead),
                    ),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }

  IconData _iconFor(String name) => switch (name) {
        'groups' => Icons.groups_rounded,
        'local_fire_department' => Icons.local_fire_department_rounded,
        'event_available' => Icons.event_available_rounded,
        _ => Icons.notifications_rounded,
      };
}

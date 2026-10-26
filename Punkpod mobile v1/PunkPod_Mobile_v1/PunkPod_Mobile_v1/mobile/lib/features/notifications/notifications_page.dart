import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/theme/app_tokens.dart';
import '../../providers/app_providers.dart';
import '../shared/notification_card.dart';

class NotificationsPage extends ConsumerWidget {
  const NotificationsPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(appControllerProvider);
    final localizations = ref.watch(appLocalizationsProvider);
    final notifications = state.workspace.notifications;
    final unread = notifications.where((item) => !item.isRead).length;

    return Scaffold(
      appBar: AppBar(
        title: Text(localizations.notifications),
        actions: [
          if (unread > 0)
            Padding(
              padding: const EdgeInsets.only(right: 18),
              child: Center(
                child: Text(
                  '$unread new',
                  style: const TextStyle(
                      fontWeight: FontWeight.w800, color: PunkPodColors.coral),
                ),
              ),
            ),
        ],
      ),
      body: notifications.isEmpty
          ? Center(child: Text(localizations.noNotifications))
          : ListView(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 28),
              children: [
                Text('A gentle nudge, when it matters.',
                    style: Theme.of(context).textTheme.headlineSmall),
                const SizedBox(height: 18),
                ...notifications.map(
                  (notification) => Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: NotificationCard(
                      notification: notification,
                      localizations: localizations,
                      onRead: () => ref
                          .read(appControllerProvider.notifier)
                          .markNotificationRead(notification.id),
                    ),
                  ),
                ),
              ],
            ),
    );
  }
}

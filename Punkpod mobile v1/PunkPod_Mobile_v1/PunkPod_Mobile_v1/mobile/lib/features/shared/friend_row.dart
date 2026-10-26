import 'package:flutter/material.dart';

import '../../core/localization/app_localizations.dart';
import '../../core/theme/app_tokens.dart';
import '../../data/models/app_models.dart';

class FriendRow extends StatelessWidget {
  const FriendRow({
    super.key,
    required this.friend,
    required this.localizations,
    required this.onToggle,
  });

  final Friend friend;
  final AppLocalizations localizations;
  final VoidCallback onToggle;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: PunkPodColors.white,
        borderRadius: BorderRadius.circular(20),
      ),
      child: Row(
        children: [
          CircleAvatar(
            radius: 24,
            backgroundColor: PunkPodColors.violet.withValues(alpha: 0.3),
            foregroundColor: PunkPodColors.ink,
            child: Text(
              friend.initials,
              style: const TextStyle(fontWeight: FontWeight.w800),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(friend.name,
                    style: Theme.of(context).textTheme.titleMedium),
                const SizedBox(height: 3),
                Text(friend.handle,
                    style: Theme.of(context).textTheme.bodySmall),
                const SizedBox(height: 4),
                Row(
                  children: [
                    Icon(
                      friend.focusMinutes > 0
                          ? Icons.bolt_rounded
                          : Icons.chat_bubble_outline_rounded,
                      size: 14,
                      color: friend.focusMinutes > 0
                          ? PunkPodColors.coral
                          : PunkPodColors.mutedInk,
                    ),
                    const SizedBox(width: 4),
                    Flexible(
                      child: Text(
                        friend.focusMinutes > 0
                            ? '${friend.status} · ${friend.focusMinutes} min'
                            : friend.status,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          TextButton(
            onPressed: onToggle,
            style: TextButton.styleFrom(
              backgroundColor:
                  friend.isConnected ? PunkPodColors.cream : PunkPodColors.lime,
              foregroundColor: PunkPodColors.ink,
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            ),
            child: Text(friend.isConnected
                ? localizations.connected
                : localizations.connect),
          ),
        ],
      ),
    );
  }
}

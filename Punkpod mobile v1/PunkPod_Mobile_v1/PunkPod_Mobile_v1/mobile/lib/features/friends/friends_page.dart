import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/theme/app_tokens.dart';
import '../../providers/app_providers.dart';
import '../shared/friend_row.dart';

class FriendsPage extends ConsumerWidget {
  const FriendsPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(appControllerProvider);
    final localizations = ref.watch(appLocalizationsProvider);
    final friends = state.workspace.friends;
    final connected = friends.where((friend) => friend.isConnected).length;
    final active = friends.where((friend) => friend.focusMinutes > 0).length;

    return Scaffold(
      appBar: AppBar(title: Text(localizations.friends)),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 28),
        children: [
          Text('Keep your orbit close.',
              style: Theme.of(context).textTheme.headlineSmall),
          const SizedBox(height: 6),
          const Text(
              'See who is learning alongside you and invite a little accountability.'),
          const SizedBox(height: 18),
          Row(
            children: [
              Expanded(
                  child: _SmallStat(
                      value: '$connected',
                      label: localizations.connected,
                      color: PunkPodColors.lime)),
              const SizedBox(width: 10),
              Expanded(
                  child: _SmallStat(
                      value: '$active',
                      label: 'In focus',
                      color: PunkPodColors.coral)),
            ],
          ),
          const SizedBox(height: 20),
          ...friends.map(
            (friend) => Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: FriendRow(
                friend: friend,
                localizations: localizations,
                onToggle: () => ref
                    .read(appControllerProvider.notifier)
                    .toggleFriend(friend.id),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _SmallStat extends StatelessWidget {
  const _SmallStat(
      {required this.value, required this.label, required this.color});

  final String value;
  final String label;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(15),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.5),
        borderRadius: BorderRadius.circular(18),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(value, style: Theme.of(context).textTheme.headlineSmall),
          const SizedBox(height: 2),
          Text(label, style: Theme.of(context).textTheme.bodySmall),
        ],
      ),
    );
  }
}

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/theme/app_tokens.dart';
import '../../providers/app_providers.dart';
import '../shared/pod_card.dart';

class PodsPage extends ConsumerStatefulWidget {
  const PodsPage({super.key});

  @override
  ConsumerState<PodsPage> createState() => _PodsPageState();
}

class _PodsPageState extends ConsumerState<PodsPage> {
  bool _joinedOnly = false;

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(appControllerProvider);
    final localizations = ref.watch(appLocalizationsProvider);
    final pods = state.workspace.pods
        .where((pod) => !_joinedOnly || pod.isJoined)
        .toList();

    return Scaffold(
      appBar: AppBar(title: Text(localizations.pods)),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 28),
        children: [
          Text('Find a room that fits your rhythm.',
              style: Theme.of(context).textTheme.headlineSmall),
          const SizedBox(height: 6),
          const Text(
              'Join a pod for accountability, shared goals, and a little more energy.'),
          const SizedBox(height: 18),
          Container(
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(
              color: PunkPodColors.ink,
              borderRadius: BorderRadius.circular(24),
            ),
            child: Row(
              children: [
                const Icon(Icons.auto_awesome_rounded,
                    color: PunkPodColors.lime),
                const SizedBox(width: 12),
                const Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Smart match',
                          style: TextStyle(
                              color: PunkPodColors.cream,
                              fontWeight: FontWeight.w800)),
                      SizedBox(height: 3),
                      Text('Find a room that fits your pace and subject.',
                          style: TextStyle(color: PunkPodColors.cream)),
                    ],
                  ),
                ),
                FilledButton(
                  onPressed: () => context.go('/matching'),
                  style: FilledButton.styleFrom(
                    backgroundColor: PunkPodColors.lime,
                    foregroundColor: PunkPodColors.ink,
                    padding: const EdgeInsets.symmetric(
                        horizontal: 12, vertical: 11),
                  ),
                  child: const Text('Match me'),
                ),
              ],
            ),
          ),
          const SizedBox(height: 18),
          SegmentedButton<bool>(
            segments: [
              ButtonSegment<bool>(
                  value: false, label: Text(localizations.pods)),
              ButtonSegment<bool>(
                  value: true, label: Text(localizations.joined)),
            ],
            selected: {_joinedOnly},
            onSelectionChanged: (selection) {
              setState(() => _joinedOnly = selection.first);
            },
          ),
          const SizedBox(height: 18),
          if (pods.isEmpty)
            const Padding(
              padding: EdgeInsets.only(top: 50),
              child: Center(
                  child: Text(
                      'No joined pods yet. Explore all pods to find your next room.')),
            )
          else
            ...pods.map(
              (pod) => Padding(
                padding: const EdgeInsets.only(bottom: 14),
                child: PodCard(
                  pod: pod,
                  localizations: localizations,
                  onToggle: () => ref
                      .read(appControllerProvider.notifier)
                      .togglePod(pod.id),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

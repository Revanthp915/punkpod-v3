import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/localization/app_localizations.dart';
import '../../core/theme/app_tokens.dart';
import '../../data/models/app_models.dart';
import '../../providers/app_providers.dart';

class MatchingPage extends ConsumerStatefulWidget {
  const MatchingPage({super.key});

  @override
  ConsumerState<MatchingPage> createState() => _MatchingPageState();
}

class _MatchingPageState extends ConsumerState<MatchingPage> {
  bool _loading = false;

  @override
  void initState() {
    super.initState();
    unawaited(_refresh());
  }

  Future<void> _refresh() async {
    setState(() => _loading = true);
    try {
      await ref.read(appControllerProvider.notifier).refreshMatches();
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(appControllerProvider);
    final localizations = ref.watch(appLocalizationsProvider);

    return Scaffold(
      appBar: AppBar(
        title: Text(localizations.matching),
        actions: [
          IconButton(
            tooltip: 'Refresh',
            onPressed: _loading ? null : _refresh,
            icon: const Icon(Icons.refresh_rounded),
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 28),
        children: [
          Text('Find your study rhythm.',
              style: Theme.of(context).textTheme.headlineSmall),
          const SizedBox(height: 6),
          const Text(
              'PunkPod prioritizes shared goals and languages. A shared language alone is never treated as a complete match.'),
          const SizedBox(height: 18),
          if (state.isDemoMode)
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: PunkPodColors.sky.withValues(alpha: 0.45),
                borderRadius: BorderRadius.circular(18),
              ),
              child: const Text(
                  'Demo matches are local sample suggestions and are not saved to a backend.'),
            ),
          const SizedBox(height: 18),
          if (_loading && state.matches.isEmpty)
            const Center(
                child: Padding(
                    padding: EdgeInsets.all(40),
                    child: CircularProgressIndicator()))
          else if (state.matches.isEmpty)
            _EmptyMatches(localizations: localizations)
          else
            ...state.matches.map(
              (match) => Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: _MatchCard(
                  match: match,
                  localizations: localizations,
                  onConnect: () => ref
                      .read(appControllerProvider.notifier)
                      .toggleMatchConnection(match.id),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _MatchCard extends StatelessWidget {
  const _MatchCard(
      {required this.match,
      required this.localizations,
      required this.onConnect});

  final StudyMatch match;
  final AppLocalizations localizations;
  final VoidCallback onConnect;

  @override
  Widget build(BuildContext context) {
    final score = (match.matchScore * 100).round();
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: PunkPodColors.white,
        borderRadius: BorderRadius.circular(24),
        border: Border.all(color: PunkPodColors.lime.withValues(alpha: 0.75)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              CircleAvatar(
                radius: 27,
                backgroundColor: PunkPodColors.ink,
                foregroundColor: PunkPodColors.lime,
                child: Text(
                  _initials(match.name),
                  style: const TextStyle(fontWeight: FontWeight.w900),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(match.name,
                        style: Theme.of(context).textTheme.titleMedium),
                    const SizedBox(height: 2),
                    Text(match.handle,
                        style: Theme.of(context).textTheme.bodySmall),
                    const SizedBox(height: 8),
                    Text(match.bio),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              Text(
                '$score%',
                style: const TextStyle(
                    color: PunkPodColors.success, fontWeight: FontWeight.w900),
              ),
            ],
          ),
          const SizedBox(height: 16),
          if (match.sharedLanguages.isNotEmpty) ...[
            Text(localizations.sharedLanguages,
                style: Theme.of(context).textTheme.labelLarge),
            const SizedBox(height: 6),
            Wrap(spacing: 6, runSpacing: 6, children: [
              for (final item in match.sharedLanguages) _Tag(item)
            ]),
          ],
          if (match.sharedGoals.isNotEmpty) ...[
            const SizedBox(height: 12),
            Text(localizations.sharedGoals,
                style: Theme.of(context).textTheme.labelLarge),
            const SizedBox(height: 6),
            Wrap(
                spacing: 6,
                runSpacing: 6,
                children: [for (final item in match.sharedGoals) _Tag(item)]),
          ],
          const SizedBox(height: 16),
          SizedBox(
            width: double.infinity,
            child: match.isConnected
                ? OutlinedButton.icon(
                    onPressed: onConnect,
                    icon: const Icon(Icons.check_rounded),
                    label: Text(localizations.requestSent),
                  )
                : FilledButton.icon(
                    onPressed: onConnect,
                    icon: const Icon(Icons.person_add_alt_1_rounded),
                    label: Text(localizations.requestConnection),
                  ),
          ),
        ],
      ),
    );
  }

  String _initials(String value) {
    final parts = value.split(' ');
    if (parts.length == 1) return parts.first.substring(0, 1);
    return '${parts.first.substring(0, 1)}${parts.last.substring(0, 1)}';
  }
}

class _Tag extends StatelessWidget {
  const _Tag(this.label);

  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(
        color: PunkPodColors.cream,
        borderRadius: BorderRadius.circular(PunkPodRadii.pill),
      ),
      child: Text(label, style: Theme.of(context).textTheme.labelMedium),
    );
  }
}

class _EmptyMatches extends StatelessWidget {
  const _EmptyMatches({required this.localizations});

  final AppLocalizations localizations;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: PunkPodColors.white,
        borderRadius: BorderRadius.circular(22),
      ),
      child: Column(
        children: [
          const Icon(Icons.hub_outlined, size: 42),
          const SizedBox(height: 12),
          Text(localizations.noMatches, textAlign: TextAlign.center),
        ],
      ),
    );
  }
}

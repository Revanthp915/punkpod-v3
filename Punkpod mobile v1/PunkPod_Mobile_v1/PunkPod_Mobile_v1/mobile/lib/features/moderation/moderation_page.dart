import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/theme/app_tokens.dart';
import '../../providers/app_providers.dart';

class ModerationPage extends ConsumerStatefulWidget {
  const ModerationPage({super.key});

  @override
  ConsumerState<ModerationPage> createState() => _ModerationPageState();
}

class _ModerationPageState extends ConsumerState<ModerationPage> {
  final _profileController = TextEditingController();
  final _detailsController = TextEditingController();
  String _reason = 'spam';
  bool _busy = false;

  static const _reasons = <String>[
    'spam',
    'harassment',
    'hate',
    'unsafe',
    'self_harm',
    'other',
  ];

  @override
  void dispose() {
    _profileController.dispose();
    _detailsController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final isDemo = ref.watch(appControllerProvider).isDemoMode;
    return Scaffold(
      appBar: AppBar(title: const Text('Safety center')),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 28),
        children: [
          Text(
            'Keep your study space respectful.',
            style: Theme.of(context).textTheme.headlineSmall,
          ),
          const SizedBox(height: 8),
          const Text(
            'You can report a profile or block contact. Reports are reviewed by trusted moderators in backend mode.',
          ),
          const SizedBox(height: 18),
          if (isDemo)
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: PunkPodColors.sky.withValues(alpha: 0.45),
                borderRadius: BorderRadius.circular(18),
              ),
              child: const Text(
                'DEMO MODE · Safety actions are previews and are not persisted.',
              ),
            ),
          const SizedBox(height: 20),
          TextFormField(
            controller: _profileController,
            decoration: const InputDecoration(
              labelText: 'Profile ID',
              hintText: 'Paste the profile UUID from a backend profile',
            ),
          ),
          const SizedBox(height: 12),
          DropdownButtonFormField<String>(
            initialValue: _reason,
            decoration: const InputDecoration(labelText: 'Report reason'),
            items: [
              for (final reason in _reasons)
                DropdownMenuItem(value: reason, child: Text(reason)),
            ],
            onChanged: (value) => setState(() => _reason = value ?? _reason),
          ),
          const SizedBox(height: 12),
          TextFormField(
            controller: _detailsController,
            minLines: 3,
            maxLines: 6,
            maxLength: 2000,
            decoration: const InputDecoration(
              labelText: 'What happened? (optional)',
              alignLabelWithHint: true,
            ),
          ),
          const SizedBox(height: 14),
          FilledButton.icon(
            onPressed: _busy ? null : _submitReport,
            icon: const Icon(Icons.flag_outlined),
            label: const Text('Submit report'),
          ),
          const SizedBox(height: 10),
          OutlinedButton.icon(
            onPressed: _busy ? null : _blockProfile,
            icon: const Icon(Icons.block_outlined),
            label: const Text('Block profile'),
          ),
        ],
      ),
    );
  }

  Future<void> _submitReport() async {
    final profileId = _profileController.text.trim();
    if (profileId.isEmpty) {
      _show('Enter a profile ID before reporting.');
      return;
    }
    setState(() => _busy = true);
    try {
      await ref
          .read(appControllerProvider.notifier)
          .submitReport(
            targetProfileId: profileId,
            reason: _reason,
            details: _detailsController.text,
          );
      _show('Report submitted for moderator review.');
    } catch (_) {
      _show(
        'The report could not be submitted. Check your backend session and try again.',
      );
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _blockProfile() async {
    final profileId = _profileController.text.trim();
    if (profileId.isEmpty) {
      _show('Enter a profile ID before blocking.');
      return;
    }
    setState(() => _busy = true);
    try {
      await ref.read(appControllerProvider.notifier).blockProfile(profileId);
      _show('Profile blocked from matching and public visibility.');
    } catch (_) {
      _show(
        'The profile could not be blocked. Check your backend session and try again.',
      );
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _show(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(context)
        .showSnackBar(SnackBar(content: Text(message)));
  }
}

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/localization/app_localizations.dart';
import '../../core/theme/app_tokens.dart';
import '../../providers/app_providers.dart';

class ProfilePage extends ConsumerWidget {
  const ProfilePage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(appControllerProvider);
    final localizations = ref.watch(appLocalizationsProvider);
    final profile = state.workspace.profile;
    final controller = ref.read(appControllerProvider.notifier);

    return Scaffold(
      appBar: AppBar(title: Text(localizations.profile)),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 28),
        children: [
          Container(
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(
              color: PunkPodColors.ink,
              borderRadius: BorderRadius.circular(28),
            ),
            child: Row(
              children: [
                CircleAvatar(
                  radius: 34,
                  backgroundColor: PunkPodColors.lime,
                  foregroundColor: PunkPodColors.ink,
                  child: Text(
                    profile.initials,
                    style: const TextStyle(
                      fontSize: 22,
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        profile.displayName,
                        style: const TextStyle(
                          color: PunkPodColors.cream,
                          fontSize: 21,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        profile.handle,
                        style: TextStyle(
                          color: PunkPodColors.cream.withValues(alpha: 0.7),
                        ),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        profile.bio,
                        style: TextStyle(
                          color: PunkPodColors.cream.withValues(alpha: 0.85),
                        ),
                      ),
                    ],
                  ),
                ),
                IconButton(
                  tooltip: localizations.save,
                  onPressed: () => _editName(context, ref, profile.displayName),
                  color: PunkPodColors.lime,
                  icon: const Icon(Icons.edit_outlined),
                ),
              ],
            ),
          ),
          const SizedBox(height: 24),
          Text(
            localizations.settings,
            style: Theme.of(context).textTheme.titleLarge,
          ),
          const SizedBox(height: 10),
          _SettingsCard(
            icon: Icons.translate_rounded,
            title: localizations.languageLabel,
            child: DropdownButton<AppLanguage>(
              value: state.language,
              underline: const SizedBox.shrink(),
              isExpanded: true,
              items: AppLanguage.values
                  .map(
                    (language) => DropdownMenuItem<AppLanguage>(
                      value: language,
                      child: Text(language.nativeName),
                    ),
                  )
                  .toList(),
              onChanged: (language) {
                if (language != null) controller.selectLanguage(language);
              },
            ),
          ),
          const SizedBox(height: 10),
          _SettingsCard(
            icon: Icons.notifications_active_outlined,
            title: localizations.reminders,
            child: Switch.adaptive(
              value: profile.remindersEnabled,
              activeThumbColor: PunkPodColors.ink,
              onChanged: controller.setReminders,
            ),
          ),
          const SizedBox(height: 10),
          _SettingsCard(
            icon: Icons.graphic_eq_rounded,
            title: localizations.focusSounds,
            child: Switch.adaptive(
              value: profile.soundEnabled,
              activeThumbColor: PunkPodColors.ink,
              onChanged: controller.setFocusSounds,
            ),
          ),
          const SizedBox(height: 20),
          if (state.isDemoMode)
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: PunkPodColors.sky.withValues(alpha: 0.42),
                borderRadius: BorderRadius.circular(20),
              ),
              child: const Row(
                children: [
                  Icon(Icons.storage_outlined),
                  SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      'Local demo data is active. Add Supabase env values to connect a backend.',
                    ),
                  ),
                ],
              ),
            ),
          const SizedBox(height: 18),
          OutlinedButton.icon(
            onPressed: () => context.push('/moderation'),
            icon: const Icon(Icons.shield_outlined),
            label: const Text('Safety center'),
          ),
          const SizedBox(height: 10),
          OutlinedButton.icon(
            onPressed: () async {
              await controller.signOut();
              if (context.mounted) context.go('/auth');
            },
            icon: const Icon(Icons.logout_rounded),
            label: Text(localizations.logout),
          ),
        ],
      ),
    );
  }

  Future<void> _editName(
    BuildContext context,
    WidgetRef ref,
    String currentName,
  ) async {
    final textController = TextEditingController(text: currentName);
    final value = await showDialog<String>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Edit display name'),
        content: TextField(
          controller: textController,
          autofocus: true,
          decoration: const InputDecoration(labelText: 'Display name'),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, textController.text),
            child: const Text('Save'),
          ),
        ],
      ),
    );
    textController.dispose();
    if (value != null && value.trim().isNotEmpty) {
      await ref.read(appControllerProvider.notifier).updateDisplayName(value);
    }
  }
}

class _SettingsCard extends StatelessWidget {
  const _SettingsCard({
    required this.icon,
    required this.title,
    required this.child,
  });

  final IconData icon;
  final String title;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.fromLTRB(16, 7, 12, 7),
      decoration: BoxDecoration(
        color: PunkPodColors.white,
        borderRadius: BorderRadius.circular(19),
      ),
      child: Row(
        children: [
          Container(
            width: 38,
            height: 38,
            decoration: BoxDecoration(
              color: PunkPodColors.cream,
              borderRadius: BorderRadius.circular(12),
            ),
            child: Icon(icon, size: 20),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Text(title, style: Theme.of(context).textTheme.titleMedium),
          ),
          Expanded(child: child),
        ],
      ),
    );
  }
}

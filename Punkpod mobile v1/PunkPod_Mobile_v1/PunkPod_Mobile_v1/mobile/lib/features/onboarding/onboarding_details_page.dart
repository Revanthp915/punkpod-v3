import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/localization/app_localizations.dart';
import '../../data/models/app_models.dart';
import '../../providers/app_providers.dart';
import '../shared/brand_mark.dart';

class OnboardingDetailsPage extends ConsumerStatefulWidget {
  const OnboardingDetailsPage({super.key});

  @override
  ConsumerState<OnboardingDetailsPage> createState() =>
      _OnboardingDetailsPageState();
}

class _OnboardingDetailsPageState extends ConsumerState<OnboardingDetailsPage> {
  final _customGoalController = TextEditingController();
  final _topicsController = TextEditingController();
  late String _categorySlug;
  late int _sessionMinutes;
  late String _availability;
  late String _level;
  late Set<String> _studyLanguages;

  static const _categories = <Map<String, String>>[
    {'slug': 'school-college', 'label': 'School and college'},
    {'slug': 'degree-courses', 'label': 'Degree courses'},
    {'slug': 'engineering', 'label': 'B.Tech and engineering'},
    {'slug': 'medical-studies', 'label': 'Medical studies'},
    {'slug': 'commerce-ca', 'label': 'Commerce and CA'},
    {'slug': 'government-exams', 'label': 'Government examinations'},
    {'slug': 'competitive-exams', 'label': 'Competitive examinations'},
    {'slug': 'skill-development', 'label': 'Skill development'},
    {
      'slug': 'professional-certifications',
      'label': 'Professional certifications'
    },
    {'slug': 'other', 'label': 'Other / custom goal'},
  ];

  static const _availabilityOptions = [
    'Flexible',
    'Morning',
    'Afternoon',
    'Evening'
  ];
  static const _levels = ['Beginner', 'Building foundations', 'Confident'];

  @override
  void initState() {
    super.initState();
    final preferences = ref.read(appControllerProvider).preferences;
    _categorySlug = preferences.categorySlug;
    _sessionMinutes = preferences.sessionMinutes;
    _availability = preferences.availabilityLabel;
    _level = preferences.level;
    _studyLanguages = preferences.studyLanguages.toSet();
    _customGoalController.text = preferences.customGoal;
    _topicsController.text = preferences.topics;
  }

  @override
  void dispose() {
    _customGoalController.dispose();
    _topicsController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final localizations = ref.watch(appLocalizationsProvider);
    final categoryLabel = _categories
        .firstWhere((item) => item['slug'] == _categorySlug)['label']!;

    return Scaffold(
      appBar: AppBar(
        leading: IconButton(
          tooltip: 'Back',
          onPressed: () => context.go('/onboarding'),
          icon: const Icon(Icons.arrow_back_rounded),
        ),
        title: const PunkPodMark(compact: true),
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 28),
          children: [
            Text('Make your pod fit you.',
                style: Theme.of(context).textTheme.headlineSmall),
            const SizedBox(height: 6),
            const Text(
                'These preferences guide language-first matching. You can change them later.'),
            const SizedBox(height: 24),
            _SectionLabel(label: 'Study direction'),
            const SizedBox(height: 8),
            DropdownButtonFormField<String>(
              initialValue: _categorySlug,
              decoration: const InputDecoration(
                  labelText: 'Course or examination category'),
              items: [
                for (final category in _categories)
                  DropdownMenuItem(
                    value: category['slug'],
                    child: Text(category['label']!),
                  ),
              ],
              onChanged: (value) =>
                  setState(() => _categorySlug = value ?? _categorySlug),
            ),
            const SizedBox(height: 12),
            TextFormField(
              controller: _customGoalController,
              decoration: InputDecoration(
                labelText: _categorySlug == 'other'
                    ? 'Custom study goal'
                    : 'Current goal (optional)',
                hintText: 'e.g. Finish organic chemistry revision',
              ),
              maxLength: 120,
            ),
            const SizedBox(height: 4),
            TextFormField(
              controller: _topicsController,
              decoration: const InputDecoration(
                labelText: 'Subjects or topics (optional)',
                hintText: 'e.g. algebra, anatomy, Python, accounting',
              ),
              maxLength: 240,
            ),
            const SizedBox(height: 12),
            Text('Your category: $categoryLabel',
                style: Theme.of(context).textTheme.bodySmall),
            const SizedBox(height: 24),
            _SectionLabel(label: 'Study languages'),
            const SizedBox(height: 8),
            const Text(
                'Select one or more languages you would like to use with your pod.'),
            const SizedBox(height: 10),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final language in AppLanguage.values)
                  FilterChip(
                    label: Text(language.nativeName),
                    selected: _studyLanguages.contains(language.code),
                    onSelected: (selected) {
                      setState(() {
                        if (selected) {
                          _studyLanguages.add(language.code);
                        } else if (_studyLanguages.length > 1) {
                          _studyLanguages.remove(language.code);
                        }
                      });
                    },
                  ),
              ],
            ),
            const SizedBox(height: 24),
            _SectionLabel(label: 'Your focus rhythm'),
            const SizedBox(height: 8),
            Text('Preferred session: $_sessionMinutes minutes'),
            Slider(
              value: _sessionMinutes.toDouble(),
              min: 15,
              max: 120,
              divisions: 7,
              label: '$_sessionMinutes minutes',
              onChanged: (value) =>
                  setState(() => _sessionMinutes = value.round()),
            ),
            const SizedBox(height: 4),
            DropdownButtonFormField<String>(
              initialValue: _availability,
              decoration:
                  const InputDecoration(labelText: 'Approximate availability'),
              items: [
                for (final option in _availabilityOptions)
                  DropdownMenuItem(value: option, child: Text(option)),
              ],
              onChanged: (value) =>
                  setState(() => _availability = value ?? _availability),
            ),
            const SizedBox(height: 12),
            DropdownButtonFormField<String>(
              initialValue: _level,
              decoration:
                  const InputDecoration(labelText: 'Current level (optional)'),
              items: [
                for (final option in _levels)
                  DropdownMenuItem(value: option, child: Text(option)),
              ],
              onChanged: (value) => setState(() => _level = value ?? _level),
            ),
            const SizedBox(height: 24),
            FilledButton.icon(
              onPressed: () async {
                final preferences = OnboardingPreferences(
                  interfaceLanguage: ref.read(appControllerProvider).language,
                  studyLanguages: _studyLanguages.toList(growable: false),
                  categorySlug: _categorySlug,
                  customGoal: _customGoalController.text.trim(),
                  topics: _topicsController.text.trim(),
                  sessionMinutes: _sessionMinutes,
                  availabilityLabel: _availability,
                  level: _level,
                );
                await ref
                    .read(appControllerProvider.notifier)
                    .saveOnboardingPreferences(preferences);
                if (context.mounted) context.go('/auth');
              },
              icon: const Icon(Icons.arrow_forward_rounded),
              label: Text(localizations.continueLabel),
            ),
          ],
        ),
      ),
    );
  }
}

class _SectionLabel extends StatelessWidget {
  const _SectionLabel({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    return Text(
      label,
      style: Theme.of(context)
          .textTheme
          .titleMedium
          ?.copyWith(fontWeight: FontWeight.w800),
    );
  }
}

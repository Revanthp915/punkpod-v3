import 'package:flutter_test/flutter_test.dart';
import 'package:punkpod_mobile/core/storage/app_storage.dart';
import 'package:punkpod_mobile/data/models/app_models.dart';
import 'package:punkpod_mobile/data/repositories/punkpod_repository.dart';
import 'package:punkpod_mobile/providers/app_providers.dart';

void main() {
  test('demo sign-in and pod membership update local state', () async {
    final controller = AppController(
      repository: DemoPunkPodRepository(),
      storage: AppStorage.inMemory(),
    );
    addTearDown(controller.dispose);

    expect(await controller.signIn('learner@example.com'), isTrue);
    expect(controller.state.isAuthenticated, isTrue);
    expect(controller.state.workspace.profile.email, 'learner@example.com');

    final pod =
        controller.state.workspace.pods.firstWhere((item) => !item.isJoined);
    await controller.togglePod(pod.id);
    final updatedPod =
        controller.state.workspace.pods.firstWhere((item) => item.id == pod.id);
    expect(updatedPod.isJoined, isTrue);
    expect(updatedPod.members, pod.members + 1);
  });

  test('focus controls pause and reset without losing the session model', () {
    final controller = AppController(
      repository: DemoPunkPodRepository(),
      storage: AppStorage.inMemory(),
    );
    addTearDown(controller.dispose);

    controller.startFocus();
    expect(controller.state.focus.isRunning, isTrue);
    controller.pauseFocus();
    expect(controller.state.focus.isRunning, isFalse);
    expect(controller.state.focus.remaining, const Duration(minutes: 25));

    controller.startBreak();
    expect(controller.state.focus.isBreak, isTrue);
    expect(controller.state.focus.remaining, const Duration(minutes: 5));
    controller.resetFocus();
    expect(controller.state.focus.isBreak, isFalse);
    expect(controller.state.focus.remaining, const Duration(minutes: 25));
  });

  test('demo onboarding preferences and matching remain locally interactive',
      () async {
    final storage = AppStorage.inMemory();
    final controller = AppController(
      repository: DemoPunkPodRepository(),
      storage: storage,
    );
    addTearDown(controller.dispose);

    final preferences = OnboardingPreferences.initial().copyWith(
      categorySlug: 'engineering',
      customGoal: 'Finish mobile systems revision',
      studyLanguages: const ['te', 'en'],
      sessionMinutes: 60,
    );
    await controller.saveOnboardingPreferences(preferences);

    expect(controller.state.onboardingComplete, isTrue);
    expect(controller.state.preferences.categorySlug, 'engineering');
    expect(storage.onboardingPreferences?.customGoal,
        'Finish mobile systems revision');
    await controller.refreshMatches();
    expect(controller.state.matches, isNotEmpty);
  });
}

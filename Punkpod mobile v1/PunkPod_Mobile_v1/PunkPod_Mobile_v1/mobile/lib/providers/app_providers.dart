import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/localization/app_localizations.dart';
import '../core/storage/app_storage.dart';
import '../data/models/app_models.dart';
import '../data/repositories/punkpod_repository.dart';

final appStorageProvider = Provider<AppStorage>((ref) {
  throw StateError('AppStorage must be overridden in main.dart.');
});

final punkPodRepositoryProvider = Provider<PunkPodRepository>((ref) {
  throw StateError('PunkPodRepository must be overridden in main.dart.');
});

final appControllerProvider = StateNotifierProvider<AppController, AppState>((
  ref,
) {
  return AppController(
    repository: ref.watch(punkPodRepositoryProvider),
    storage: ref.watch(appStorageProvider),
  );
});

final appLocalizationsProvider = Provider<AppLocalizations>((ref) {
  final language = ref.watch(
    appControllerProvider.select((state) => state.language),
  );
  return AppLocalizations(language);
});

class AppController extends StateNotifier<AppState> {
  AppController({
    required PunkPodRepository repository,
    required AppStorage storage,
  })  : _repository = repository,
        _storage = storage,
        super(
          AppState.initial(
            language: storage.language,
            onboardingComplete: storage.onboardingComplete,
            isAuthenticated: repository.isDemoMode
                ? storage.savedEmail != null
                : repository.hasAuthenticatedSession,
            isDemoMode: repository.isDemoMode,
            workspace: repository.initialWorkspace,
            preferences: storage.onboardingPreferences ??
                OnboardingPreferences.initial(language: storage.language),
            matches: repository.initialMatches,
          ),
        ) {
    unawaited(_bootstrap());
    _authSubscription = _repository.authStateChanges.listen(
      _handleAuthStateChange,
    );
  }

  final PunkPodRepository _repository;
  final AppStorage _storage;
  Timer? _focusTimer;
  late final StreamSubscription<bool> _authSubscription;

  Future<void> _handleAuthStateChange(bool isAuthenticated) async {
    if (!mounted) return;
    if (!isAuthenticated) {
      state = state.copyWith(isAuthenticated: false, authLinkSent: false);
      return;
    }
    var workspace = await _repository.loadWorkspace();
    try {
      workspace =
          await _repository.saveOnboardingPreferences(state.preferences);
    } catch (_) {
      // Keep the authenticated session usable; onboarding can be retried from
      // the profile/settings surface after the backend is available.
    }
    if (!mounted) return;
    state = state.copyWith(
      isAuthenticated: true,
      authLinkSent: false,
      workspace: workspace,
    );
  }

  Future<void> _bootstrap() async {
    final workspace = await _repository.loadWorkspace();
    final savedEmail = _storage.savedEmail;
    final hydratedWorkspace = savedEmail == null
        ? workspace
        : workspace.copyWith(
            profile: workspace.profile.copyWith(email: savedEmail),
          );
    state = state.copyWith(workspace: hydratedWorkspace);
  }

  Future<void> selectLanguage(AppLanguage language) async {
    state = state.copyWith(
      language: language,
      preferences: state.preferences.copyWith(interfaceLanguage: language),
    );
    await _storage.writeLanguage(language);
    if (state.isAuthenticated || _repository.isDemoMode) {
      await _repository.setLanguage(language);
    }
  }

  Future<void> saveOnboardingPreferences(
    OnboardingPreferences preferences,
  ) async {
    state = state.copyWith(preferences: preferences);
    await _storage.writeOnboardingPreferences(preferences);
    if (state.isAuthenticated || _repository.isDemoMode) {
      final workspace = await _repository.saveOnboardingPreferences(
        preferences,
      );
      state = state.copyWith(workspace: workspace);
    }
    await completeOnboarding();
  }

  Future<void> refreshMatches() async {
    final matches = await _repository.findMatches();
    state = state.copyWith(matches: matches);
  }

  Future<void> completeOnboarding() async {
    state = state.copyWith(onboardingComplete: true);
    await _storage.writeOnboardingComplete(true);
  }

  Future<bool> signIn(String email) async {
    final cleanEmail = email.trim();
    if (!isValidEmail(cleanEmail)) return false;

    state = state.copyWith(isBusy: true);
    try {
      final workspace = await _repository.authenticateWithEmail(cleanEmail);
      await _storage.writeEmail(cleanEmail);
      final needsVerification = _repository.requiresEmailVerification;
      state = state.copyWith(
        isAuthenticated: !needsVerification,
        authLinkSent: needsVerification,
        isBusy: false,
        workspace: workspace,
      );
      return true;
    } catch (_) {
      state = state.copyWith(isBusy: false);
      return false;
    }
  }

  Future<void> signOut() async {
    _focusTimer?.cancel();
    await _repository.signOut();
    await _storage.clearSession();
    state = state.copyWith(
      isAuthenticated: false,
      authLinkSent: false,
      isBusy: false,
    );
  }

  Future<void> togglePod(String podId) async {
    final workspace = await _repository.togglePodMembership(podId);
    state = state.copyWith(workspace: workspace);
  }

  Future<void> toggleFriend(String friendId) async {
    final workspace = await _repository.toggleFriendConnection(friendId);
    state = state.copyWith(workspace: workspace);
  }

  Future<void> toggleMatchConnection(String matchId) async {
    final workspace = await _repository.toggleFriendConnection(matchId);
    final matches = state.matches.map((match) {
      if (match.id != matchId) return match;
      return match.copyWith(isConnected: !match.isConnected);
    }).toList(growable: false);
    state = state.copyWith(workspace: workspace, matches: matches);
  }

  Future<void> markNotificationRead(String notificationId) async {
    final workspace = await _repository.markNotificationRead(notificationId);
    state = state.copyWith(workspace: workspace);
  }

  Future<void> updateDisplayName(String displayName) async {
    final workspace = await _repository.updateDisplayName(displayName);
    state = state.copyWith(workspace: workspace);
  }

  Future<void> setReminders(bool enabled) async {
    final workspace = await _repository.setReminderEnabled(enabled);
    state = state.copyWith(workspace: workspace);
  }

  Future<void> setFocusSounds(bool enabled) async {
    final workspace = await _repository.setSoundEnabled(enabled);
    state = state.copyWith(workspace: workspace);
  }

  Future<void> submitReport({
    required String targetProfileId,
    required String reason,
    required String details,
  }) {
    return _repository.submitReport(
      targetProfileId: targetProfileId,
      reason: reason,
      details: details,
    );
  }

  Future<void> blockProfile(String profileId) {
    return _repository.blockProfile(profileId);
  }

  void startFocus() {
    if (state.focus.isRunning) return;
    state = state.copyWith(focus: state.focus.copyWith(isRunning: true));
    _startTimer();
  }

  void pauseFocus() {
    _focusTimer?.cancel();
    state = state.copyWith(focus: state.focus.copyWith(isRunning: false));
  }

  void startBreak() {
    _focusTimer?.cancel();
    state = state.copyWith(
      focus: const FocusSession(
        remaining: Duration(minutes: 5),
        isRunning: true,
        isBreak: true,
      ),
    );
    _startTimer();
  }

  void resetFocus() {
    _focusTimer?.cancel();
    state = state.copyWith(focus: FocusSession.initial());
  }

  static bool isValidEmail(String value) {
    return RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(value);
  }

  void _startTimer() {
    _focusTimer?.cancel();
    _focusTimer = Timer.periodic(const Duration(seconds: 1), (_) {
      final current = state.focus;
      if (current.remaining.inSeconds <= 1) {
        _focusTimer?.cancel();
        state = state.copyWith(
          focus: current.copyWith(remaining: Duration.zero, isRunning: false),
        );
        if (!current.isBreak) {
          unawaited(_recordCompletedFocus(current));
        }
        return;
      }
      state = state.copyWith(
        focus: current.copyWith(
          remaining: current.remaining - const Duration(seconds: 1),
        ),
      );
    });
  }

  Future<void> _recordCompletedFocus(FocusSession session) async {
    try {
      final workspace = await _repository.recordFocusSession(
        actualSeconds: session.remaining == Duration.zero ? 25 * 60 : 0,
        plannedMinutes: 25,
      );
      state = state.copyWith(workspace: workspace);
    } catch (_) {
      // The timer remains usable locally; production UI should surface a retry
      // state when the backend write fails. No success message is emitted here.
    }
  }

  @override
  void dispose() {
    _focusTimer?.cancel();
    _authSubscription.cancel();
    super.dispose();
  }
}

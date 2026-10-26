import 'package:supabase_flutter/supabase_flutter.dart';

import '../../core/localization/app_localizations.dart';
import '../models/app_models.dart';

abstract interface class PunkPodRepository {
  bool get isDemoMode;
  bool get hasAuthenticatedSession;
  bool get requiresEmailVerification;
  PunkPodWorkspace get initialWorkspace;
  List<StudyMatch> get initialMatches;
  Stream<bool> get authStateChanges;

  Future<PunkPodWorkspace> loadWorkspace();
  Future<PunkPodWorkspace> setLanguage(AppLanguage language);
  Future<PunkPodWorkspace> saveOnboardingPreferences(
    OnboardingPreferences preferences,
  );
  Future<List<StudyMatch>> findMatches();
  Future<PunkPodWorkspace> authenticateWithEmail(String email);
  Future<void> signOut();
  Future<PunkPodWorkspace> togglePodMembership(String podId);
  Future<PunkPodWorkspace> toggleFriendConnection(String friendId);
  Future<PunkPodWorkspace> markNotificationRead(String notificationId);
  Future<PunkPodWorkspace> updateDisplayName(String displayName);
  Future<PunkPodWorkspace> setReminderEnabled(bool enabled);
  Future<PunkPodWorkspace> setSoundEnabled(bool enabled);
  Future<void> submitReport({
    required String targetProfileId,
    required String reason,
    required String details,
  });
  Future<void> blockProfile(String profileId);
  Future<PunkPodWorkspace> recordFocusSession({
    required int actualSeconds,
    required int plannedMinutes,
  });
}

class DemoPunkPodRepository implements PunkPodRepository {
  DemoPunkPodRepository() : _workspace = PunkPodWorkspace.demo();

  PunkPodWorkspace _workspace;

  @override
  bool get isDemoMode => true;

  @override
  bool get hasAuthenticatedSession => false;

  @override
  bool get requiresEmailVerification => false;

  @override
  PunkPodWorkspace get initialWorkspace => PunkPodWorkspace.demo();

  @override
  Stream<bool> get authStateChanges => const Stream<bool>.empty();

  @override
  List<StudyMatch> get initialMatches => const [
    StudyMatch(
      id: 'maya',
      name: 'Maya Rao',
      handle: '@mayamakes',
      bio: 'Design notes, quiet rooms, and one clear next step.',
      matchScore: 0.92,
      sharedLanguages: ['English', 'Telugu'],
      sharedGoals: ['Project practice'],
      isConnected: true,
    ),
    StudyMatch(
      id: 'arjun',
      name: 'Arjun Menon',
      handle: '@arjunbuilds',
      bio: 'Engineering student building a consistent revision rhythm.',
      matchScore: 0.84,
      sharedLanguages: ['English'],
      sharedGoals: ['Technical practice'],
      isConnected: false,
    ),
  ];

  @override
  Future<PunkPodWorkspace> loadWorkspace() async => _workspace;

  @override
  Future<PunkPodWorkspace> setLanguage(AppLanguage language) async =>
      _workspace;

  @override
  Future<PunkPodWorkspace> saveOnboardingPreferences(
    OnboardingPreferences preferences,
  ) async => _workspace;

  @override
  Future<List<StudyMatch>> findMatches() async => initialMatches;

  @override
  Future<PunkPodWorkspace> authenticateWithEmail(String email) async {
    final localName = email.split('@').first.trim();
    final displayName = localName.isEmpty
        ? _workspace.profile.displayName
        : localName.substring(0, 1).toUpperCase() + localName.substring(1);
    _workspace = _workspace.copyWith(
      profile: _workspace.profile.copyWith(
        displayName: displayName,
        email: email,
        initials: _initials(displayName),
      ),
    );
    return _workspace;
  }

  @override
  Future<void> signOut() async {}

  @override
  Future<PunkPodWorkspace> togglePodMembership(String podId) async {
    final pods = _workspace.pods
        .map((pod) {
          if (pod.id != podId) return pod;
          final joining = !pod.isJoined;
          final nextMembers = joining
              ? (pod.members + 1).clamp(0, pod.maxMembers).toInt()
              : (pod.members - 1).clamp(0, pod.maxMembers).toInt();
          return pod.copyWith(isJoined: joining, members: nextMembers);
        })
        .toList(growable: false);
    _workspace = _workspace.copyWith(pods: pods);
    return _workspace;
  }

  @override
  Future<PunkPodWorkspace> toggleFriendConnection(String friendId) async {
    final friends = _workspace.friends
        .map((friend) {
          if (friend.id != friendId) return friend;
          return friend.copyWith(isConnected: !friend.isConnected);
        })
        .toList(growable: false);
    _workspace = _workspace.copyWith(friends: friends);
    return _workspace;
  }

  @override
  Future<PunkPodWorkspace> markNotificationRead(String notificationId) async {
    final notifications = _workspace.notifications
        .map((notification) {
          if (notification.id != notificationId) return notification;
          return notification.copyWith(isRead: true);
        })
        .toList(growable: false);
    _workspace = _workspace.copyWith(notifications: notifications);
    return _workspace;
  }

  @override
  Future<PunkPodWorkspace> updateDisplayName(String displayName) async {
    final trimmed = displayName.trim();
    if (trimmed.isNotEmpty) {
      _workspace = _workspace.copyWith(
        profile: _workspace.profile.copyWith(
          displayName: trimmed,
          initials: _initials(trimmed),
        ),
      );
    }
    return _workspace;
  }

  @override
  Future<PunkPodWorkspace> setReminderEnabled(bool enabled) async {
    _workspace = _workspace.copyWith(
      profile: _workspace.profile.copyWith(remindersEnabled: enabled),
    );
    return _workspace;
  }

  @override
  Future<PunkPodWorkspace> setSoundEnabled(bool enabled) async {
    _workspace = _workspace.copyWith(
      profile: _workspace.profile.copyWith(soundEnabled: enabled),
    );
    return _workspace;
  }

  @override
  Future<void> submitReport({
    required String targetProfileId,
    required String reason,
    required String details,
  }) async {}

  @override
  Future<void> blockProfile(String profileId) async {}

  @override
  Future<PunkPodWorkspace> recordFocusSession({
    required int actualSeconds,
    required int plannedMinutes,
  }) async {
    final minutes = (actualSeconds / 60).floor();
    _workspace = _workspace.copyWith(
      dashboard: _workspace.dashboard.copyWith(
        focusMinutesToday: _workspace.dashboard.focusMinutesToday + minutes,
        points: _workspace.dashboard.points + minutes,
      ),
    );
    return _workspace;
  }

  String _initials(String value) {
    final parts = value.trim().split(RegExp(r'\s+'));
    if (parts.length == 1) return parts.first.substring(0, 1).toUpperCase();
    return '${parts.first.substring(0, 1)}${parts.last.substring(0, 1)}'
        .toUpperCase();
  }
}

/// Backend-backed repository boundary. All writes are awaited and failures are
/// allowed to reach the controller instead of being presented as persisted.
class SupabasePunkPodRepository implements PunkPodRepository {
  SupabasePunkPodRepository(this._client) : _cache = PunkPodWorkspace.empty();

  final SupabaseClient _client;
  PunkPodWorkspace _cache;

  @override
  bool get isDemoMode => false;

  @override
  bool get hasAuthenticatedSession => _client.auth.currentSession != null;

  @override
  bool get requiresEmailVerification => true;

  @override
  PunkPodWorkspace get initialWorkspace => PunkPodWorkspace.empty();

  @override
  List<StudyMatch> get initialMatches => const [];

  @override
  Stream<bool> get authStateChanges => _client.auth.onAuthStateChange
      .map((event) => event.session != null)
      .distinct();

  @override
  Future<PunkPodWorkspace> loadWorkspace() async {
    final user = _client.auth.currentUser;
    if (user == null) return _cache;

    final profileRow = await _client
        .from('profiles')
        .select(
          'display_name,handle,bio,interface_language,reminders_enabled,focus_sounds_enabled',
        )
        .eq('id', user.id)
        .maybeSingle();

    final profile = _profileFromRow(
      profileRow,
      user.email ?? _cache.profile.email,
    );
    final pods = await _loadPods(user.id);
    final notifications = await _loadNotifications(user.id);
    _cache = _cache.copyWith(
      profile: profile,
      pods: pods,
      notifications: notifications,
    );
    return _cache;
  }

  @override
  Future<PunkPodWorkspace> setLanguage(AppLanguage language) async {
    final user = _requireUser();
    await _client
        .from('profiles')
        .update({'interface_language': language.code})
        .eq('id', user.id);
    return _cache;
  }

  @override
  Future<PunkPodWorkspace> saveOnboardingPreferences(
    OnboardingPreferences preferences,
  ) async {
    final user = _requireUser();
    final availability = _availabilityWindow(preferences.availabilityLabel);
    await _client
        .from('profiles')
        .update({
          'interface_language': preferences.interfaceLanguage.code,
          'preferred_session_minutes': preferences.sessionMinutes,
          'availability_start': availability.$1,
          'availability_end': availability.$2,
          'study_level': preferences.level,
        })
        .eq('id', user.id);

    await _client
        .from('profile_language_preferences')
        .delete()
        .eq('profile_id', user.id);
    await _client.from('profile_language_preferences').insert([
      for (var index = 0; index < preferences.studyLanguages.length; index++)
        {
          'profile_id': user.id,
          'language_code': preferences.studyLanguages[index],
          'proficiency': preferences.level == 'Confident'
              ? 'advanced'
              : 'intermediate',
          'is_learning': true,
          'is_primary': index == 0,
        },
    ]);

    await _client
        .from('profile_custom_goals')
        .delete()
        .eq('profile_id', user.id)
        .eq('is_primary', true);
    final goalTitle = preferences.customGoal.trim().isEmpty
        ? preferences.categorySlug
        : preferences.customGoal.trim();
    await _client.from('profile_custom_goals').insert({
      'profile_id': user.id,
      'title': goalTitle,
      'details': preferences.topics.trim(),
      'is_primary': true,
    });
    return loadWorkspace();
  }

  @override
  Future<List<StudyMatch>> findMatches() async {
    _requireUser();
    final response = await _client.functions.invoke(
      'matching',
      body: {'limit': 12},
    );
    final payload = response.data;
    final rows = payload is Map<String, dynamic> ? payload['matches'] : null;
    if (rows is! List) return const [];
    return rows
        .whereType<Map<String, dynamic>>()
        .map((row) {
          final languages =
              (row['sharedLanguageCodes'] as List<dynamic>? ?? const [])
                  .whereType<String>()
                  .toList(growable: false);
          final goals = (row['sharedGoalIds'] as List<dynamic>? ?? const [])
              .whereType<String>()
              .toList(growable: false);
          return StudyMatch(
            id: _value(row['id'], 'match'),
            name: _value(row['display_name'], 'PunkPod learner'),
            handle: _value(row['handle'], '@learner'),
            bio: _value(row['bio'], 'Looking for a steady study rhythm.'),
            matchScore: (row['matchScore'] as num?)?.toDouble() ?? 0,
            sharedLanguages: languages,
            sharedGoals: goals,
            isConnected: false,
          );
        })
        .toList(growable: false);
  }

  @override
  Future<PunkPodWorkspace> authenticateWithEmail(String email) async {
    await _client.auth.signInWithOtp(
      email: email,
      emailRedirectTo: 'punkpod://auth-callback',
    );
    return _cache.copyWith(profile: _cache.profile.copyWith(email: email));
  }

  @override
  Future<void> signOut() async {
    await _client.auth.signOut();
    _cache = PunkPodWorkspace.empty();
  }

  @override
  Future<PunkPodWorkspace> togglePodMembership(String podId) async {
    final user = _requireUser();
    final existing = await _client
        .from('pod_memberships')
        .select('status')
        .eq('pod_id', podId)
        .eq('profile_id', user.id)
        .maybeSingle();
    final isJoining = existing == null || existing['status'] != 'active';
    if (isJoining) {
      await _client.from('pod_memberships').upsert({
        'pod_id': podId,
        'profile_id': user.id,
        'role': 'member',
        'status': 'active',
        'left_at': null,
      }, onConflict: 'pod_id,profile_id');
    } else {
      await _client
          .from('pod_memberships')
          .update({
            'status': 'left',
            'left_at': DateTime.now().toUtc().toIso8601String(),
          })
          .eq('pod_id', podId)
          .eq('profile_id', user.id);
    }
    return loadWorkspace();
  }

  @override
  Future<PunkPodWorkspace> toggleFriendConnection(String friendId) async {
    final user = _requireUser();
    final rows = await _client
        .from('friendships')
        .select('id,requester_id,addressee_id,status')
        .or('requester_id.eq.${user.id},addressee_id.eq.${user.id}');
    final existing = (rows as List<dynamic>).cast<Map<String, dynamic>>().where(
      (row) {
        return row['requester_id'] == friendId ||
            row['addressee_id'] == friendId;
      },
    ).firstOrNull;

    if (existing == null) {
      await _client.from('friendships').insert({
        'requester_id': user.id,
        'addressee_id': friendId,
        'status': 'pending',
      });
    } else {
      await _client.from('friendships').delete().eq('id', existing['id']);
    }
    return loadWorkspace();
  }

  @override
  Future<PunkPodWorkspace> markNotificationRead(String notificationId) async {
    final user = _requireUser();
    await _client
        .from('notifications')
        .update({'read_at': DateTime.now().toUtc().toIso8601String()})
        .eq('id', notificationId)
        .eq('recipient_id', user.id);
    return loadWorkspace();
  }

  @override
  Future<PunkPodWorkspace> updateDisplayName(String displayName) async {
    final user = _requireUser();
    final trimmed = displayName.trim();
    if (trimmed.isEmpty) return _cache;
    await _client
        .from('profiles')
        .update({'display_name': trimmed})
        .eq('id', user.id);
    return loadWorkspace();
  }

  @override
  Future<PunkPodWorkspace> setReminderEnabled(bool enabled) async {
    final user = _requireUser();
    await _client
        .from('profiles')
        .update({'reminders_enabled': enabled})
        .eq('id', user.id);
    return loadWorkspace();
  }

  @override
  Future<PunkPodWorkspace> setSoundEnabled(bool enabled) async {
    final user = _requireUser();
    await _client
        .from('profiles')
        .update({'focus_sounds_enabled': enabled})
        .eq('id', user.id);
    return loadWorkspace();
  }

  @override
  Future<void> submitReport({
    required String targetProfileId,
    required String reason,
    required String details,
  }) async {
    final user = _requireUser();
    await _client.from('reports').insert({
      'reporter_id': user.id,
      'target_profile_id': targetProfileId,
      'reason': reason,
      'details': details.trim(),
    });
  }

  @override
  Future<void> blockProfile(String profileId) async {
    final user = _requireUser();
    await _client.from('profile_blocks').upsert({
      'blocker_id': user.id,
      'blocked_id': profileId,
    });
  }

  @override
  Future<PunkPodWorkspace> recordFocusSession({
    required int actualSeconds,
    required int plannedMinutes,
  }) async {
    final user = _requireUser();
    final endedAt = DateTime.now().toUtc();
    final startedAt = endedAt.subtract(Duration(seconds: actualSeconds));
    await _client.from('focus_sessions').insert({
      'profile_id': user.id,
      'started_at': startedAt.toIso8601String(),
      'ended_at': endedAt.toIso8601String(),
      'planned_minutes': plannedMinutes,
      'actual_seconds': actualSeconds,
      'status': 'completed',
      'is_shared': false,
    });
    return loadWorkspace();
  }

  (String?, String?) _availabilityWindow(String label) => switch (label) {
    'Morning' => ('06:00:00', '12:00:00'),
    'Afternoon' => ('12:00:00', '17:00:00'),
    'Evening' => ('17:00:00', '23:00:00'),
    _ => (null, null),
  };

  User _requireUser() {
    final user = _client.auth.currentUser;
    if (user == null) {
      throw StateError('A verified PunkPod session is required.');
    }
    return user;
  }

  UserProfile _profileFromRow(Map<String, dynamic>? row, String email) {
    final displayName = _value(
      row?['display_name'],
      _cache.profile.displayName,
    );
    return _cache.profile.copyWith(
      displayName: displayName,
      email: email,
      handle: _value(row?['handle'], _cache.profile.handle),
      bio: _value(row?['bio'], _cache.profile.bio),
      initials: _initials(displayName),
      remindersEnabled:
          row?['reminders_enabled'] as bool? ?? _cache.profile.remindersEnabled,
      soundEnabled:
          row?['focus_sounds_enabled'] as bool? ?? _cache.profile.soundEnabled,
    );
  }

  Future<List<StudyPod>> _loadPods(String userId) async {
    final rows = await _client
        .from('pods')
        .select(
          'id,name,description,max_members,visibility,pod_memberships(profile_id,status)',
        )
        .eq('status', 'active')
        .order('created_at', ascending: false)
        .limit(20);
    return (rows as List<dynamic>).indexed
        .map((entry) {
          final index = entry.$1;
          final row = entry.$2 as Map<String, dynamic>;
          final memberships =
              (row['pod_memberships'] as List<dynamic>? ?? const <dynamic>[])
                  .whereType<Map<String, dynamic>>()
                  .where((membership) => membership['status'] == 'active')
                  .toList(growable: false);
          return StudyPod(
            id: _value(row['id'], 'pod-$index'),
            title: _value(row['name'], 'PunkPod study room'),
            course: 'Shared study goal',
            description: _value(
              row['description'],
              'A focused room for consistent progress.',
            ),
            members: memberships.length,
            maxMembers: (row['max_members'] as num?)?.toInt() ?? 6,
            nextSession: 'Open now',
            tag: row['visibility'] == 'private' ? 'Private' : 'Discoverable',
            isJoined: memberships.any(
              (membership) => membership['profile_id'] == userId,
            ),
            accent: PodAccent.values[index % PodAccent.values.length],
          );
        })
        .toList(growable: false);
  }

  Future<List<AppNotification>> _loadNotifications(String userId) async {
    final rows = await _client
        .from('notifications')
        .select('id,notification_type,payload,read_at,created_at')
        .eq('recipient_id', userId)
        .order('created_at', ascending: false)
        .limit(20);
    return (rows as List<dynamic>)
        .map((raw) {
          final row = raw as Map<String, dynamic>;
          final payload = row['payload'] is Map<String, dynamic>
              ? row['payload'] as Map<String, dynamic>
              : const <String, dynamic>{};
          final type = _value(row['notification_type'], 'system');
          return AppNotification(
            id: _value(row['id'], 'notification'),
            title: _value(payload['title'], _notificationTitle(type)),
            body: _value(
              payload['body'],
              'Open PunkPod to see the latest update.',
            ),
            timeLabel: _timeLabel(row['created_at']),
            isRead: row['read_at'] != null,
            iconName: _notificationIcon(type),
          );
        })
        .toList(growable: false);
  }

  String _notificationTitle(String type) => switch (type) {
    'friend_request' => 'New friend request',
    'friendship_accepted' => 'Friend request accepted',
    'pod_invite' => 'You were invited to a pod',
    'focus_reminder' => 'Your focus room is ready',
    _ => 'PunkPod update',
  };

  String _notificationIcon(String type) => switch (type) {
    'friend_request' || 'friendship_accepted' => 'groups',
    'focus_reminder' => 'event_available',
    _ => 'notifications',
  };

  String _timeLabel(Object? raw) {
    final date = DateTime.tryParse(raw is String ? raw : '');
    if (date == null) return 'Recently';
    final minutes = DateTime.now().toUtc().difference(date.toUtc()).inMinutes;
    if (minutes < 1) return 'Now';
    if (minutes < 60) return '$minutes min ago';
    final hours = minutes ~/ 60;
    if (hours < 24) return '$hours hr ago';
    return '${hours ~/ 24}d ago';
  }

  String _value(Object? value, String fallback) {
    return value is String && value.trim().isNotEmpty ? value : fallback;
  }

  String _initials(String value) {
    final parts = value.trim().split(RegExp(r'\s+'));
    if (parts.length == 1 && parts.first.isNotEmpty) {
      return parts.first.substring(0, 1).toUpperCase();
    }
    if (parts.isEmpty) return 'NL';
    return '${parts.first.substring(0, 1)}${parts.last.substring(0, 1)}'
        .toUpperCase();
  }
}

import '../../core/localization/app_localizations.dart';

enum PodAccent {
  lime,
  coral,
  sky,
  violet,
}

class DashboardData {
  const DashboardData({
    required this.focusMinutesToday,
    required this.dailyGoalMinutes,
    required this.streakDays,
    required this.points,
  });

  final int focusMinutesToday;
  final int dailyGoalMinutes;
  final int streakDays;
  final int points;

  DashboardData copyWith({
    int? focusMinutesToday,
    int? dailyGoalMinutes,
    int? streakDays,
    int? points,
  }) {
    return DashboardData(
      focusMinutesToday: focusMinutesToday ?? this.focusMinutesToday,
      dailyGoalMinutes: dailyGoalMinutes ?? this.dailyGoalMinutes,
      streakDays: streakDays ?? this.streakDays,
      points: points ?? this.points,
    );
  }
}

class UserProfile {
  const UserProfile({
    required this.displayName,
    required this.email,
    required this.handle,
    required this.bio,
    required this.initials,
    required this.remindersEnabled,
    required this.soundEnabled,
  });

  final String displayName;
  final String email;
  final String handle;
  final String bio;
  final String initials;
  final bool remindersEnabled;
  final bool soundEnabled;

  UserProfile copyWith({
    String? displayName,
    String? email,
    String? handle,
    String? bio,
    String? initials,
    bool? remindersEnabled,
    bool? soundEnabled,
  }) {
    return UserProfile(
      displayName: displayName ?? this.displayName,
      email: email ?? this.email,
      handle: handle ?? this.handle,
      bio: bio ?? this.bio,
      initials: initials ?? this.initials,
      remindersEnabled: remindersEnabled ?? this.remindersEnabled,
      soundEnabled: soundEnabled ?? this.soundEnabled,
    );
  }
}

class StudyPod {
  const StudyPod({
    required this.id,
    required this.title,
    required this.course,
    required this.description,
    required this.members,
    required this.maxMembers,
    required this.nextSession,
    required this.tag,
    required this.isJoined,
    required this.accent,
  });

  final String id;
  final String title;
  final String course;
  final String description;
  final int members;
  final int maxMembers;
  final String nextSession;
  final String tag;
  final bool isJoined;
  final PodAccent accent;

  StudyPod copyWith({
    String? title,
    String? course,
    String? description,
    int? members,
    int? maxMembers,
    String? nextSession,
    String? tag,
    bool? isJoined,
    PodAccent? accent,
  }) {
    return StudyPod(
      id: id,
      title: title ?? this.title,
      course: course ?? this.course,
      description: description ?? this.description,
      members: members ?? this.members,
      maxMembers: maxMembers ?? this.maxMembers,
      nextSession: nextSession ?? this.nextSession,
      tag: tag ?? this.tag,
      isJoined: isJoined ?? this.isJoined,
      accent: accent ?? this.accent,
    );
  }
}

class Friend {
  const Friend({
    required this.id,
    required this.name,
    required this.handle,
    required this.initials,
    required this.status,
    required this.focusMinutes,
    required this.isConnected,
  });

  final String id;
  final String name;
  final String handle;
  final String initials;
  final String status;
  final int focusMinutes;
  final bool isConnected;

  Friend copyWith({
    String? name,
    String? handle,
    String? initials,
    String? status,
    int? focusMinutes,
    bool? isConnected,
  }) {
    return Friend(
      id: id,
      name: name ?? this.name,
      handle: handle ?? this.handle,
      initials: initials ?? this.initials,
      status: status ?? this.status,
      focusMinutes: focusMinutes ?? this.focusMinutes,
      isConnected: isConnected ?? this.isConnected,
    );
  }
}

class AppNotification {
  const AppNotification({
    required this.id,
    required this.title,
    required this.body,
    required this.timeLabel,
    required this.isRead,
    required this.iconName,
  });

  final String id;
  final String title;
  final String body;
  final String timeLabel;
  final bool isRead;
  final String iconName;

  AppNotification copyWith({
    String? title,
    String? body,
    String? timeLabel,
    bool? isRead,
    String? iconName,
  }) {
    return AppNotification(
      id: id,
      title: title ?? this.title,
      body: body ?? this.body,
      timeLabel: timeLabel ?? this.timeLabel,
      isRead: isRead ?? this.isRead,
      iconName: iconName ?? this.iconName,
    );
  }
}

class PunkPodWorkspace {
  const PunkPodWorkspace({
    required this.dashboard,
    required this.profile,
    required this.pods,
    required this.friends,
    required this.notifications,
  });

  final DashboardData dashboard;
  final UserProfile profile;
  final List<StudyPod> pods;
  final List<Friend> friends;
  final List<AppNotification> notifications;

  PunkPodWorkspace copyWith({
    DashboardData? dashboard,
    UserProfile? profile,
    List<StudyPod>? pods,
    List<Friend>? friends,
    List<AppNotification>? notifications,
  }) {
    return PunkPodWorkspace(
      dashboard: dashboard ?? this.dashboard,
      profile: profile ?? this.profile,
      pods: pods ?? this.pods,
      friends: friends ?? this.friends,
      notifications: notifications ?? this.notifications,
    );
  }

  factory PunkPodWorkspace.empty() {
    return const PunkPodWorkspace(
      dashboard: DashboardData(
        focusMinutesToday: 0,
        dailyGoalMinutes: 90,
        streakDays: 0,
        points: 0,
      ),
      profile: UserProfile(
        displayName: 'New learner',
        email: '',
        handle: '@newlearner',
        bio: 'Choose a goal and find your first study pod.',
        initials: 'NL',
        remindersEnabled: true,
        soundEnabled: false,
      ),
      pods: [],
      friends: [],
      notifications: [],
    );
  }

  factory PunkPodWorkspace.demo() {
    return const PunkPodWorkspace(
      dashboard: DashboardData(
        focusMinutesToday: 68,
        dailyGoalMinutes: 90,
        streakDays: 7,
        points: 1240,
      ),
      profile: UserProfile(
        displayName: 'Asha',
        email: 'asha@punkpod.demo',
        handle: '@ashastudies',
        bio: 'Learning in public, one focused round at a time.',
        initials: 'AS',
        remindersEnabled: true,
        soundEnabled: false,
      ),
      pods: [
        StudyPod(
          id: 'product-design',
          title: 'Product Design Sprint',
          course: 'Design systems',
          description:
              'Quiet co-working for people shipping thoughtful products.',
          members: 14,
          maxMembers: 20,
          nextSession: 'Today · 7:30 PM',
          tag: 'Creative',
          isJoined: true,
          accent: PodAccent.lime,
        ),
        StudyPod(
          id: 'exam-lab',
          title: 'Exam Lab',
          course: 'Entrance prep',
          description:
              'Accountability rounds, quick check-ins, zero judgement.',
          members: 18,
          maxMembers: 25,
          nextSession: 'Tomorrow · 6:00 AM',
          tag: 'High energy',
          isJoined: false,
          accent: PodAccent.coral,
        ),
        StudyPod(
          id: 'language-loop',
          title: 'Language Loop',
          course: 'English fluency',
          description: 'Practice, listen, and share a small win every day.',
          members: 9,
          maxMembers: 16,
          nextSession: 'Wed · 8:00 PM',
          tag: 'Community',
          isJoined: false,
          accent: PodAccent.sky,
        ),
        StudyPod(
          id: 'code-campfire',
          title: 'Code Campfire',
          course: 'Mobile development',
          description:
              'Build in public with friendly builders across time zones.',
          members: 12,
          maxMembers: 18,
          nextSession: 'Thu · 9:00 PM',
          tag: 'Builders',
          isJoined: false,
          accent: PodAccent.violet,
        ),
      ],
      friends: [
        Friend(
          id: 'maya',
          name: 'Maya Rao',
          handle: '@mayamakes',
          initials: 'MR',
          status: 'In a focus round',
          focusMinutes: 42,
          isConnected: true,
        ),
        Friend(
          id: 'arjun',
          name: 'Arjun Menon',
          handle: '@arjunbuilds',
          initials: 'AM',
          status: 'Planning next sprint',
          focusMinutes: 26,
          isConnected: true,
        ),
        Friend(
          id: 'sana',
          name: 'Sana Iyer',
          handle: '@sanareads',
          initials: 'SI',
          status: 'Ready to connect',
          focusMinutes: 0,
          isConnected: false,
        ),
        Friend(
          id: 'dev',
          name: 'Dev Kapoor',
          handle: '@devloops',
          initials: 'DK',
          status: 'Reviewing notes',
          focusMinutes: 18,
          isConnected: false,
        ),
      ],
      notifications: [
        AppNotification(
          id: 'n1',
          title: 'Maya joined your focus round',
          body: 'Your pod is warming up. Start a round when you are ready.',
          timeLabel: '8 min ago',
          isRead: false,
          iconName: 'groups',
        ),
        AppNotification(
          id: 'n2',
          title: 'Your streak reached 7 days',
          body: 'That is a full week of showing up. Keep the orbit going.',
          timeLabel: 'Yesterday',
          isRead: false,
          iconName: 'local_fire_department',
        ),
        AppNotification(
          id: 'n3',
          title: 'Exam Lab starts tomorrow',
          body: 'A 25-minute focus room is scheduled for 6:00 AM.',
          timeLabel: 'Yesterday',
          isRead: true,
          iconName: 'event_available',
        ),
      ],
    );
  }
}

class OnboardingPreferences {
  const OnboardingPreferences({
    required this.interfaceLanguage,
    required this.studyLanguages,
    required this.categorySlug,
    required this.customGoal,
    required this.topics,
    required this.sessionMinutes,
    required this.availabilityLabel,
    required this.level,
  });

  final AppLanguage interfaceLanguage;
  final List<String> studyLanguages;
  final String categorySlug;
  final String customGoal;
  final String topics;
  final int sessionMinutes;
  final String availabilityLabel;
  final String level;

  factory OnboardingPreferences.initial(
      {AppLanguage language = AppLanguage.en}) {
    return OnboardingPreferences(
      interfaceLanguage: language,
      studyLanguages: const ['en'],
      categorySlug: 'school-college',
      customGoal: '',
      topics: '',
      sessionMinutes: 25,
      availabilityLabel: 'Flexible',
      level: 'Building foundations',
    );
  }

  OnboardingPreferences copyWith({
    AppLanguage? interfaceLanguage,
    List<String>? studyLanguages,
    String? categorySlug,
    String? customGoal,
    String? topics,
    int? sessionMinutes,
    String? availabilityLabel,
    String? level,
  }) {
    return OnboardingPreferences(
      interfaceLanguage: interfaceLanguage ?? this.interfaceLanguage,
      studyLanguages: studyLanguages ?? this.studyLanguages,
      categorySlug: categorySlug ?? this.categorySlug,
      customGoal: customGoal ?? this.customGoal,
      topics: topics ?? this.topics,
      sessionMinutes: sessionMinutes ?? this.sessionMinutes,
      availabilityLabel: availabilityLabel ?? this.availabilityLabel,
      level: level ?? this.level,
    );
  }

  Map<String, Object?> toJson() {
    return {
      'interfaceLanguage': interfaceLanguage.code,
      'studyLanguages': studyLanguages,
      'categorySlug': categorySlug,
      'customGoal': customGoal,
      'topics': topics,
      'sessionMinutes': sessionMinutes,
      'availabilityLabel': availabilityLabel,
      'level': level,
    };
  }

  factory OnboardingPreferences.fromJson(Map<String, dynamic> json) {
    final languages = (json['studyLanguages'] as List<dynamic>?)
            ?.whereType<String>()
            .toList(growable: false) ??
        const ['en'];
    return OnboardingPreferences(
      interfaceLanguage:
          appLanguageFromCode(json['interfaceLanguage'] as String?),
      studyLanguages: languages.isEmpty ? const ['en'] : languages,
      categorySlug: json['categorySlug'] as String? ?? 'school-college',
      customGoal: json['customGoal'] as String? ?? '',
      topics: json['topics'] as String? ?? '',
      sessionMinutes: (json['sessionMinutes'] as num?)?.toInt() ?? 25,
      availabilityLabel: json['availabilityLabel'] as String? ?? 'Flexible',
      level: json['level'] as String? ?? 'Building foundations',
    );
  }
}

class StudyMatch {
  const StudyMatch({
    required this.id,
    required this.name,
    required this.handle,
    required this.bio,
    required this.matchScore,
    required this.sharedLanguages,
    required this.sharedGoals,
    required this.isConnected,
  });

  final String id;
  final String name;
  final String handle;
  final String bio;
  final double matchScore;
  final List<String> sharedLanguages;
  final List<String> sharedGoals;
  final bool isConnected;

  StudyMatch copyWith({bool? isConnected}) {
    return StudyMatch(
      id: id,
      name: name,
      handle: handle,
      bio: bio,
      matchScore: matchScore,
      sharedLanguages: sharedLanguages,
      sharedGoals: sharedGoals,
      isConnected: isConnected ?? this.isConnected,
    );
  }
}

class FocusSession {
  const FocusSession({
    required this.remaining,
    required this.isRunning,
    required this.isBreak,
  });

  final Duration remaining;
  final bool isRunning;
  final bool isBreak;

  FocusSession copyWith({
    Duration? remaining,
    bool? isRunning,
    bool? isBreak,
  }) {
    return FocusSession(
      remaining: remaining ?? this.remaining,
      isRunning: isRunning ?? this.isRunning,
      isBreak: isBreak ?? this.isBreak,
    );
  }

  factory FocusSession.initial() {
    return const FocusSession(
      remaining: Duration(minutes: 25),
      isRunning: false,
      isBreak: false,
    );
  }
}

class AppState {
  const AppState({
    required this.language,
    required this.onboardingComplete,
    required this.isAuthenticated,
    required this.authLinkSent,
    required this.isDemoMode,
    required this.isBusy,
    required this.workspace,
    required this.preferences,
    required this.matches,
    required this.focus,
  });

  final AppLanguage language;
  final bool onboardingComplete;
  final bool isAuthenticated;
  final bool authLinkSent;
  final bool isDemoMode;
  final bool isBusy;
  final PunkPodWorkspace workspace;
  final OnboardingPreferences preferences;
  final List<StudyMatch> matches;
  final FocusSession focus;

  factory AppState.initial({
    required AppLanguage language,
    required bool onboardingComplete,
    required bool isAuthenticated,
    required bool isDemoMode,
    required PunkPodWorkspace workspace,
    OnboardingPreferences? preferences,
    List<StudyMatch>? matches,
  }) {
    return AppState(
      language: language,
      onboardingComplete: onboardingComplete,
      isAuthenticated: isAuthenticated,
      authLinkSent: false,
      isDemoMode: isDemoMode,
      isBusy: false,
      workspace: workspace,
      preferences:
          preferences ?? OnboardingPreferences.initial(language: language),
      matches: matches ?? const <StudyMatch>[],
      focus: FocusSession.initial(),
    );
  }

  AppState copyWith({
    AppLanguage? language,
    bool? onboardingComplete,
    bool? isAuthenticated,
    bool? authLinkSent,
    bool? isBusy,
    PunkPodWorkspace? workspace,
    OnboardingPreferences? preferences,
    List<StudyMatch>? matches,
    FocusSession? focus,
  }) {
    return AppState(
      language: language ?? this.language,
      onboardingComplete: onboardingComplete ?? this.onboardingComplete,
      isAuthenticated: isAuthenticated ?? this.isAuthenticated,
      authLinkSent: authLinkSent ?? this.authLinkSent,
      isDemoMode: isDemoMode,
      isBusy: isBusy ?? this.isBusy,
      workspace: workspace ?? this.workspace,
      preferences: preferences ?? this.preferences,
      matches: matches ?? this.matches,
      focus: focus ?? this.focus,
    );
  }
}

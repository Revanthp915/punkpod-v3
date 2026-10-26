import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../features/auth/auth_page.dart';
import '../features/friends/friends_page.dart';
import '../features/home/home_page.dart';
import '../features/matching/matching_page.dart';
import '../features/moderation/moderation_page.dart';
import '../features/notifications/notifications_page.dart';
import '../features/onboarding/onboarding_details_page.dart';
import '../features/onboarding/onboarding_page.dart';
import '../features/pods/pods_page.dart';
import '../features/profile/profile_page.dart';
import '../features/shared/app_navigation_shell.dart';
import '../features/shared/splash_page.dart';
import '../features/study_room/study_room_page.dart';

final appRouterProvider = Provider<GoRouter>((ref) {
  return GoRouter(
    initialLocation: '/splash',
    routes: [
      GoRoute(path: '/splash', builder: (context, state) => const SplashPage()),
      GoRoute(
        path: '/onboarding',
        builder: (context, state) => const OnboardingPage(),
      ),
      GoRoute(
        path: '/onboarding/details',
        builder: (context, state) => const OnboardingDetailsPage(),
      ),
      GoRoute(path: '/auth', builder: (context, state) => const AuthPage()),
      ShellRoute(
        builder: (context, state, child) => AppNavigationShell(child: child),
        routes: [
          GoRoute(path: '/home', builder: (context, state) => const HomePage()),
          GoRoute(path: '/pods', builder: (context, state) => const PodsPage()),
          GoRoute(
            path: '/study-room',
            builder: (context, state) => const StudyRoomPage(),
          ),
          GoRoute(
            path: '/matching',
            builder: (context, state) => const MatchingPage(),
          ),
          GoRoute(
            path: '/friends',
            builder: (context, state) => const FriendsPage(),
          ),
          GoRoute(
            path: '/notifications',
            builder: (context, state) => const NotificationsPage(),
          ),
          GoRoute(
            path: '/profile',
            builder: (context, state) => const ProfilePage(),
          ),
          GoRoute(
            path: '/moderation',
            builder: (context, state) => const ModerationPage(),
          ),
        ],
      ),
    ],
  );
});

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:punkpod_mobile/app.dart';
import 'package:punkpod_mobile/core/storage/app_storage.dart';
import 'package:punkpod_mobile/data/repositories/punkpod_repository.dart';
import 'package:punkpod_mobile/providers/app_providers.dart';

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('demo user can complete onboarding and open home',
      (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          appStorageProvider.overrideWithValue(AppStorage.inMemory()),
          punkPodRepositoryProvider.overrideWithValue(DemoPunkPodRepository()),
        ],
        child: const PunkPodApp(),
      ),
    );

    await tester.pump(const Duration(milliseconds: 1000));
    await tester.pumpAndSettle();
    expect(find.text('Choose your language'), findsOneWidget);

    await tester.tap(find.text('Continue'));
    await tester.pumpAndSettle();
    expect(find.text('Make your pod fit you.'), findsOneWidget);

    await tester.tap(find.text('Continue'));
    await tester.pumpAndSettle();
    expect(find.text('Welcome to the pod.'), findsOneWidget);

    await tester.enterText(find.byType(TextFormField), 'learner@example.com');
    await tester.tap(find.text('Send magic link'));
    await tester.pumpAndSettle();
    expect(find.text("Today's orbit"), findsOneWidget);
  });
}

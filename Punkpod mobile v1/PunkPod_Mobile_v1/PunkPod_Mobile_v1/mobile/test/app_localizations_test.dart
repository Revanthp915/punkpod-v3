import 'package:flutter_test/flutter_test.dart';
import 'package:punkpod_mobile/core/localization/app_localizations.dart';

void main() {
  test('all supported languages provide essential onboarding strings', () {
    for (final language in AppLanguage.values) {
      final localizations = AppLocalizations(language);
      expect(localizations.chooseLanguage, isNotEmpty);
      expect(localizations.continueLabel, isNotEmpty);
      expect(localizations.signInTitle, isNotEmpty);
      expect(localizations.startFocus, isNotEmpty);
      expect(localizations.appName, 'PunkPod');
    }
  });

  test('unknown language codes safely fall back to English', () {
    expect(appLanguageFromCode('not-a-language'), AppLanguage.en);
    expect(appLanguageFromCode(null), AppLanguage.en);
  });
}

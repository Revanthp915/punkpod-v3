import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../localization/app_localizations.dart';
import '../../data/models/app_models.dart';

class AppStorage {
  AppStorage._({
    this._preferences,
    this._secureStorage,
    this._cachedEmail,
    this._cachedPreferences,
    this._memory,
  });

  final SharedPreferences? _preferences;
  final FlutterSecureStorage? _secureStorage;
  final Map<String, Object?>? _memory;
  String? _cachedEmail;
  OnboardingPreferences? _cachedPreferences;

  static const _languageKey = 'punkpod.language';
  static const _onboardingKey = 'punkpod.onboarding_complete';
  static const _emailKey = 'punkpod.email';
  static const _preferencesKey = 'punkpod.onboarding_preferences';

  static Future<AppStorage> create() async {
    final preferences = await SharedPreferences.getInstance();
    final secureStorage = const FlutterSecureStorage();
    final email = await secureStorage.read(key: _emailKey);
    final rawPreferences = preferences.getString(_preferencesKey);
    OnboardingPreferences? cachedPreferences;
    if (rawPreferences != null) {
      try {
        cachedPreferences = OnboardingPreferences.fromJson(
          jsonDecode(rawPreferences) as Map<String, dynamic>,
        );
      } catch (_) {
        cachedPreferences = null;
      }
    }
    return AppStorage._(
      preferences: preferences,
      secureStorage: secureStorage,
      cachedEmail: email,
      cachedPreferences: cachedPreferences,
    );
  }

  factory AppStorage.inMemory() {
    return AppStorage._(memory: <String, Object?>{});
  }

  AppLanguage get language {
    final value = _readString(_languageKey);
    return appLanguageFromCode(value);
  }

  bool get onboardingComplete => _readBool(_onboardingKey);

  String? get savedEmail => _cachedEmail;

  OnboardingPreferences? get onboardingPreferences => _cachedPreferences;

  Future<void> writeLanguage(AppLanguage language) async {
    await _writeString(_languageKey, language.code);
  }

  Future<void> writeOnboardingComplete(bool value) async {
    await _writeBool(_onboardingKey, value);
  }

  Future<void> writeOnboardingPreferences(
    OnboardingPreferences preferences,
  ) async {
    _cachedPreferences = preferences;
    final encoded = jsonEncode(preferences.toJson());
    if (_preferences != null) {
      await _preferences.setString(_preferencesKey, encoded);
    } else {
      _memory?[_preferencesKey] = encoded;
    }
  }

  Future<void> writeEmail(String email) async {
    _cachedEmail = email;
    if (_secureStorage != null) {
      await _secureStorage.write(key: _emailKey, value: email);
    } else {
      _memory?[_emailKey] = email;
    }
  }

  Future<void> clearSession() async {
    _cachedEmail = null;
    if (_secureStorage != null) {
      await _secureStorage.delete(key: _emailKey);
    } else {
      _memory?.remove(_emailKey);
    }
  }

  String? _readString(String key) {
    if (_preferences != null) {
      return _preferences.getString(key);
    }
    return _memory?[key] as String?;
  }

  bool _readBool(String key) {
    if (_preferences != null) {
      return _preferences.getBool(key) ?? false;
    }
    return _memory?[key] as bool? ?? false;
  }

  Future<void> _writeString(String key, String value) async {
    if (_preferences != null) {
      await _preferences.setString(key, value);
    } else {
      _memory?[key] = value;
    }
  }

  Future<void> _writeBool(String key, bool value) async {
    if (_preferences != null) {
      await _preferences.setBool(key, value);
    } else {
      _memory?[key] = value;
    }
  }
}

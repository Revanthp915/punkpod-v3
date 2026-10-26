import 'package:flutter/material.dart';

import 'app_tokens.dart';

abstract final class PunkPodTheme {
  static ThemeData light() {
    final base = ThemeData.light(useMaterial3: true);
    final colorScheme = ColorScheme.fromSeed(
      seedColor: PunkPodColors.lime,
      brightness: Brightness.light,
      surface: PunkPodColors.cream,
    );

    return base.copyWith(
      colorScheme: colorScheme.copyWith(
        primary: PunkPodColors.ink,
        onPrimary: PunkPodColors.cream,
        secondary: PunkPodColors.coral,
        onSecondary: PunkPodColors.ink,
        surface: PunkPodColors.cream,
      ),
      scaffoldBackgroundColor: PunkPodColors.cream,
      appBarTheme: const AppBarTheme(
        backgroundColor: PunkPodColors.cream,
        foregroundColor: PunkPodColors.ink,
        elevation: 0,
        centerTitle: false,
      ),
      cardTheme: CardThemeData(
        color: PunkPodColors.white,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(PunkPodRadii.lg),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: PunkPodColors.white,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(PunkPodRadii.md),
          borderSide: BorderSide.none,
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(PunkPodRadii.md),
          borderSide: const BorderSide(color: PunkPodColors.mist),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(PunkPodRadii.md),
          borderSide: const BorderSide(color: PunkPodColors.ink, width: 1.5),
        ),
        contentPadding: const EdgeInsets.symmetric(
          horizontal: PunkPodSpacing.md,
          vertical: PunkPodSpacing.md,
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: PunkPodColors.ink,
          foregroundColor: PunkPodColors.cream,
          minimumSize: const Size.fromHeight(52),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(PunkPodRadii.md),
          ),
          textStyle: const TextStyle(fontWeight: FontWeight.w700),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: PunkPodColors.ink,
          minimumSize: const Size.fromHeight(48),
          side: const BorderSide(color: PunkPodColors.ink),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(PunkPodRadii.md),
          ),
        ),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: PunkPodColors.white,
        indicatorColor: PunkPodColors.lime,
        labelTextStyle: const WidgetStatePropertyAll(
          TextStyle(fontSize: 11, fontWeight: FontWeight.w700),
        ),
      ),
      chipTheme: base.chipTheme.copyWith(
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(PunkPodRadii.pill),
        ),
      ),
      textTheme: base.textTheme.copyWith(
        displaySmall: base.textTheme.displaySmall?.copyWith(
          fontWeight: FontWeight.w800,
          letterSpacing: -1,
          color: PunkPodColors.ink,
        ),
        headlineSmall: base.textTheme.headlineSmall?.copyWith(
          fontWeight: FontWeight.w800,
          letterSpacing: -0.5,
          color: PunkPodColors.ink,
        ),
        titleLarge: base.textTheme.titleLarge?.copyWith(
          fontWeight: FontWeight.w800,
          color: PunkPodColors.ink,
        ),
        titleMedium: base.textTheme.titleMedium?.copyWith(
          fontWeight: FontWeight.w700,
          color: PunkPodColors.ink,
        ),
        bodyMedium: base.textTheme.bodyMedium?.copyWith(
          color: PunkPodColors.mutedInk,
          height: 1.35,
        ),
      ),
    );
  }
}

# Shared Dart layout

The implementation adapts the requested layout to Flutter conventions:

- `core/` contains configuration, storage, localization, and theme tokens.
- `data/models/` and `data/repositories/` are the shared model/data boundaries.
- `providers/` contains Riverpod state, `router/` contains GoRouter navigation, and `features/` contains user-facing flows and reusable feature widgets.
- The placeholder `services/`, `state/`, `navigation/`, `widgets/`, `app/`, `models/`, `repositories/`, `config/`, `localization/`, and `theme/` folders are reserved for future extractions without forcing duplicate Dart libraries today.

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/localization/app_localizations.dart';
import '../../core/theme/app_tokens.dart';
import '../../providers/app_providers.dart';
import '../shared/brand_mark.dart';
import '../shared/demo_mode_banner.dart';

class AuthPage extends ConsumerStatefulWidget {
  const AuthPage({super.key});

  @override
  ConsumerState<AuthPage> createState() => _AuthPageState();
}

class _AuthPageState extends ConsumerState<AuthPage> {
  final _formKey = GlobalKey<FormState>();
  final _emailController = TextEditingController();

  @override
  void dispose() {
    _emailController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(appControllerProvider);
    final localizations = ref.watch(appLocalizationsProvider);

    return Scaffold(
      appBar: AppBar(
        leading: IconButton(
          tooltip: 'Back',
          onPressed: () => context.go('/onboarding'),
          icon: const Icon(Icons.arrow_back_rounded),
        ),
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(24, 12, 24, 24),
          children: [
            const PunkPodMark(),
            const SizedBox(height: 42),
            Text(localizations.signInTitle,
                style: Theme.of(context).textTheme.displaySmall),
            const SizedBox(height: 10),
            Text(localizations.signInBody),
            const SizedBox(height: 28),
            Form(
              key: _formKey,
              child: TextFormField(
                controller: _emailController,
                keyboardType: TextInputType.emailAddress,
                textInputAction: TextInputAction.done,
                decoration: InputDecoration(
                  labelText: localizations.emailLabel,
                  hintText: localizations.emailHint,
                  prefixIcon: const Icon(Icons.alternate_email_rounded),
                ),
                validator: (value) {
                  final email = value?.trim() ?? '';
                  return email.isEmpty || !AppController.isValidEmail(email)
                      ? localizations.invalidEmail
                      : null;
                },
                onFieldSubmitted: (_) => _submit(),
              ),
            ),
            const SizedBox(height: 16),
            FilledButton.icon(
              onPressed: state.isBusy ? null : _submit,
              icon: state.isBusy
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(
                          strokeWidth: 2, color: PunkPodColors.cream),
                    )
                  : const Icon(Icons.mark_email_read_outlined),
              label: Text(localizations.sendMagicLink),
            ),
            const SizedBox(height: 18),
            if (state.isDemoMode) DemoModeBanner(localizations: localizations),
            const SizedBox(height: 22),
            Center(
              child: TextButton(
                onPressed: () => context.go('/onboarding'),
                child: Text('Change ${state.language.nativeName}'),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _submit() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    final success = await ref
        .read(appControllerProvider.notifier)
        .signIn(_emailController.text);
    if (!mounted) return;
    if (success) {
      final appState = ref.read(appControllerProvider);
      if (appState.authLinkSent) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
              content: Text(ref.read(appLocalizationsProvider).magicLinkSent)),
        );
      } else {
        context.go('/home');
      }
    } else {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
            content:
                Text('We could not start your session. Please try again.')),
      );
    }
  }
}

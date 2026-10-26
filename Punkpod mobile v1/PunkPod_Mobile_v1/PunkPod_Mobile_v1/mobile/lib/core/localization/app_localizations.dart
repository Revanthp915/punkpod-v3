import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';

enum AppLanguage {
  en,
  te,
  hi,
  ml,
  kn,
  ta,
}

extension AppLanguageDetails on AppLanguage {
  String get code => switch (this) {
        AppLanguage.en => 'en',
        AppLanguage.te => 'te',
        AppLanguage.hi => 'hi',
        AppLanguage.ml => 'ml',
        AppLanguage.kn => 'kn',
        AppLanguage.ta => 'ta',
      };

  String get nativeName => switch (this) {
        AppLanguage.en => 'English',
        AppLanguage.te => 'తెలుగు',
        AppLanguage.hi => 'हिन्दी',
        AppLanguage.ml => 'മലയാളം',
        AppLanguage.kn => 'ಕನ್ನಡ',
        AppLanguage.ta => 'தமிழ்',
      };
}

AppLanguage appLanguageFromCode(String? code) {
  return AppLanguage.values.firstWhere(
    (language) => language.code == code,
    orElse: () => AppLanguage.en,
  );
}

class PunkPodLocalizationsDelegate
    extends LocalizationsDelegate<AppLocalizations> {
  const PunkPodLocalizationsDelegate();

  @override
  bool isSupported(Locale locale) => AppLanguage.values
      .any((language) => language.code == locale.languageCode);

  @override
  Future<AppLocalizations> load(Locale locale) async => SynchronousFuture(
      AppLocalizations(appLanguageFromCode(locale.languageCode)));

  @override
  bool shouldReload(covariant LocalizationsDelegate<AppLocalizations> old) =>
      false;
}

class AppLocalizations {
  const AppLocalizations(this.language);

  final AppLanguage language;

  String text(String key) {
    return _strings[language]?[key] ?? _strings[AppLanguage.en]?[key] ?? key;
  }

  String get appName => 'PunkPod';
  String get tagline => text('tagline');
  String get chooseLanguage => text('chooseLanguage');
  String get continueLabel => text('continueLabel');
  String get onboardingTitle => text('onboardingTitle');
  String get onboardingBody => text('onboardingBody');
  String get signInTitle => text('signInTitle');
  String get signInBody => text('signInBody');
  String get emailLabel => text('emailLabel');
  String get emailHint => text('emailHint');
  String get sendMagicLink => text('sendMagicLink');
  String get magicLinkSent => text('magicLinkSent');
  String get demoMode => text('demoMode');
  String get demoModeDescription => text('demoModeDescription');
  String get homeTitle => text('homeTitle');
  String get dashboardSubtitle => text('dashboardSubtitle');
  String get dailyGoal => text('dailyGoal');
  String get focusMinutes => text('focusMinutes');
  String get currentStreak => text('currentStreak');
  String get points => text('points');
  String get findYourPod => text('findYourPod');
  String get pods => text('pods');
  String get joined => text('joined');
  String get join => text('join');
  String get studyRoom => text('studyRoom');
  String get startFocus => text('startFocus');
  String get pause => text('pause');
  String get resume => text('resume');
  String get startBreak => text('startBreak');
  String get reset => text('reset');
  String get focusSession => text('focusSession');
  String get breakSession => text('breakSession');
  String get friends => text('friends');
  String get matching => text('matching');
  String get matchMe => text('matchMe');
  String get matchScore => text('matchScore');
  String get requestConnection => text('requestConnection');
  String get requestSent => text('requestSent');
  String get noMatches => text('noMatches');
  String get sharedLanguages => text('sharedLanguages');
  String get sharedGoals => text('sharedGoals');
  String get connect => text('connect');
  String get connected => text('connected');
  String get notifications => text('notifications');
  String get markRead => text('markRead');
  String get profile => text('profile');
  String get settings => text('settings');
  String get languageLabel => text('language');
  String get reminders => text('reminders');
  String get focusSounds => text('focusSounds');
  String get save => text('save');
  String get logout => text('logout');
  String get backToHome => text('backToHome');
  String get invalidEmail => text('invalidEmail');
  String get noNotifications => text('noNotifications');
  String get focusComplete => text('focusComplete');
  String get takeABreak => text('takeABreak');
  String get welcomeBack => text('welcomeBack');

  static const Map<AppLanguage, Map<String, String>> _strings = {
    AppLanguage.en: {
      'tagline': 'Study together. Go further.',
      'chooseLanguage': 'Choose your language',
      'continueLabel': 'Continue',
      'onboardingTitle': 'A better way to stay in the zone.',
      'onboardingBody':
          'Find your people, build momentum, and make focused study feel less lonely.',
      'signInTitle': 'Welcome to the pod.',
      'signInBody': 'Use your email to receive a secure magic link.',
      'emailLabel': 'Email address',
      'emailHint': 'you@example.com',
      'sendMagicLink': 'Send magic link',
      'magicLinkSent': 'Check your email for a secure sign-in link.',
      'demoMode': 'Demo mode',
      'demoModeDescription':
          'Supabase is not configured. Your progress is saved locally for this demo.',
      'homeTitle': 'Today\'s orbit',
      'dashboardSubtitle': 'Small sessions. Real momentum.',
      'dailyGoal': 'Daily goal',
      'focusMinutes': 'Focus minutes',
      'currentStreak': 'Day streak',
      'points': 'Pod points',
      'findYourPod': 'Find your pod',
      'pods': 'Pods',
      'joined': 'Joined',
      'join': 'Join',
      'studyRoom': 'Study room',
      'startFocus': 'Start focus',
      'pause': 'Pause',
      'resume': 'Resume',
      'startBreak': 'Start break',
      'reset': 'Reset',
      'focusSession': 'Focus session',
      'breakSession': 'Break session',
      'friends': 'Friends',
      'matching': 'Matching',
      'matchMe': 'Find my matches',
      'matchScore': 'compatibility',
      'requestConnection': 'Connect',
      'requestSent': 'Request sent',
      'noMatches':
          'No matches yet. Add a goal and language to improve your pod fit.',
      'sharedLanguages': 'Shared languages',
      'sharedGoals': 'Shared goals',
      'connect': 'Connect',
      'connected': 'Connected',
      'notifications': 'Notifications',
      'markRead': 'Mark read',
      'profile': 'Profile',
      'settings': 'Settings',
      'language': 'Language',
      'reminders': 'Session reminders',
      'focusSounds': 'Focus sounds',
      'save': 'Save',
      'logout': 'Log out',
      'backToHome': 'Back to home',
      'invalidEmail': 'Enter a valid email address.',
      'noNotifications': 'You are all caught up.',
      'focusComplete': 'Focus complete',
      'takeABreak': 'Take a short reset before your next round.',
      'welcomeBack': 'Welcome back',
    },
    AppLanguage.te: {
      'tagline': 'కలిసి చదువు. ఇంకా ముందుకు వెళ్లు.',
      'chooseLanguage': 'మీ భాషను ఎంచుకోండి',
      'continueLabel': 'కొనసాగించు',
      'onboardingTitle': 'ఫోకస్‌లో ఉండటానికి మంచి మార్గం.',
      'onboardingBody':
          'మీ వాళ్లను కనుగొని, ఉత్సాహాన్ని పెంచుకుని, చదువును ఒంటరిగా అనిపించకుండా చేయండి.',
      'signInTitle': 'పాడ్‌కు స్వాగతం.',
      'signInBody': 'సురక్షిత మ్యాజిక్ లింక్ కోసం మీ ఇమెయిల్‌ను ఉపయోగించండి.',
      'emailLabel': 'ఇమెయిల్ చిరునామా',
      'emailHint': 'you@example.com',
      'sendMagicLink': 'మ్యాజిక్ లింక్ పంపు',
      'magicLinkSent': 'సురక్షిత సైన్-ఇన్ లింక్ కోసం మీ ఇమెయిల్‌ను చూడండి.',
      'demoMode': 'డెమో మోడ్',
      'demoModeDescription':
          'Supabase కాన్ఫిగర్ కాలేదు. ఈ డెమో కోసం మీ పురోగతి స్థానికంగా సేవ్ అవుతుంది.',
      'homeTitle': 'ఈరోజు ప్రయాణం',
      'dashboardSubtitle': 'చిన్న సెషన్లు. నిజమైన పురోగతి.',
      'dailyGoal': 'రోజువారీ లక్ష్యం',
      'focusMinutes': 'ఫోకస్ నిమిషాలు',
      'currentStreak': 'రోజుల స్ట్రీక్',
      'points': 'పాడ్ పాయింట్లు',
      'findYourPod': 'మీ పాడ్‌ను కనుగొనండి',
      'pods': 'పాడ్స్',
      'joined': 'చేరారు',
      'join': 'చేరండి',
      'studyRoom': 'స్టడీ రూమ్',
      'startFocus': 'ఫోకస్ ప్రారంభించు',
      'pause': 'ఆపు',
      'resume': 'మళ్లీ ప్రారంభించు',
      'startBreak': 'విరామం ప్రారంభించు',
      'reset': 'రీసెట్',
      'focusSession': 'ఫోకస్ సెషన్',
      'breakSession': 'విరామ సెషన్',
      'friends': 'స్నేహితులు',
      'connect': 'కనెక్ట్',
      'connected': 'కనెక్ట్ అయింది',
      'notifications': 'నోటిఫికేషన్స్',
      'markRead': 'చదివినట్లు గుర్తించు',
      'profile': 'ప్రొఫైల్',
      'settings': 'సెట్టింగ్స్',
      'language': 'భాష',
      'reminders': 'సెషన్ రిమైండర్లు',
      'focusSounds': 'ఫోకస్ సౌండ్స్',
      'save': 'సేవ్',
      'logout': 'లాగ్ అవుట్',
      'backToHome': 'హోమ్‌కు తిరిగి',
      'invalidEmail': 'సరైన ఇమెయిల్ చిరునామా ఇవ్వండి.',
      'noNotifications': 'మీరు అన్నింటినీ చూసారు.',
      'focusComplete': 'ఫోకస్ పూర్తైంది',
      'takeABreak': 'తర్వాతి రౌండ్‌కు ముందు చిన్న విరామం తీసుకోండి.',
      'welcomeBack': 'తిరిగి స్వాగతం',
    },
    AppLanguage.hi: {
      'tagline': 'साथ पढ़ें। और आगे बढ़ें।',
      'chooseLanguage': 'अपनी भाषा चुनें',
      'continueLabel': 'जारी रखें',
      'onboardingTitle': 'फोकस में रहने का बेहतर तरीका।',
      'onboardingBody':
          'अपने लोग खोजें, रफ्तार बनाएं और पढ़ाई को कम अकेला महसूस करें।',
      'signInTitle': 'पॉड में आपका स्वागत है।',
      'signInBody': 'सुरक्षित मैजिक लिंक पाने के लिए अपना ईमेल दें।',
      'emailLabel': 'ईमेल पता',
      'emailHint': 'you@example.com',
      'sendMagicLink': 'मैजिक लिंक भेजें',
      'magicLinkSent': 'सुरक्षित साइन-इन लिंक के लिए अपना ईमेल देखें।',
      'demoMode': 'डेमो मोड',
      'demoModeDescription':
          'Supabase कॉन्फ़िगर नहीं है। इस डेमो के लिए आपकी प्रगति स्थानीय रूप से सेव होगी।',
      'homeTitle': 'आज की कक्षा',
      'dashboardSubtitle': 'छोटे सत्र। असली रफ्तार।',
      'dailyGoal': 'दैनिक लक्ष्य',
      'focusMinutes': 'फोकस मिनट',
      'currentStreak': 'दिनों की स्ट्रीक',
      'points': 'पॉड पॉइंट्स',
      'findYourPod': 'अपना पॉड खोजें',
      'pods': 'पॉड्स',
      'joined': 'जुड़े हैं',
      'join': 'जुड़ें',
      'studyRoom': 'स्टडी रूम',
      'startFocus': 'फोकस शुरू करें',
      'pause': 'रोकें',
      'resume': 'फिर शुरू करें',
      'startBreak': 'ब्रेक शुरू करें',
      'reset': 'रीसेट',
      'focusSession': 'फोकस सत्र',
      'breakSession': 'ब्रेक सत्र',
      'friends': 'दोस्त',
      'connect': 'कनेक्ट',
      'connected': 'कनेक्टेड',
      'notifications': 'सूचनाएं',
      'markRead': 'पढ़ा हुआ चिन्हित करें',
      'profile': 'प्रोफ़ाइल',
      'settings': 'सेटिंग्स',
      'language': 'भाषा',
      'reminders': 'सत्र रिमाइंडर',
      'focusSounds': 'फोकस साउंड्स',
      'save': 'सेव',
      'logout': 'लॉग आउट',
      'backToHome': 'होम पर लौटें',
      'invalidEmail': 'मान्य ईमेल पता दर्ज करें।',
      'noNotifications': 'आप सभी अपडेट देख चुके हैं।',
      'focusComplete': 'फोकस पूरा हुआ',
      'takeABreak': 'अगले राउंड से पहले छोटा ब्रेक लें।',
      'welcomeBack': 'वापसी पर स्वागत है',
    },
    AppLanguage.ml: {
      'tagline': 'ഒരുമിച്ച് പഠിക്കൂ. മുന്നോട്ട് പോവൂ.',
      'chooseLanguage': 'നിങ്ങളുടെ ഭാഷ തിരഞ്ഞെടുക്കൂ',
      'continueLabel': 'തുടരുക',
      'onboardingTitle': 'ഫോക്കസിൽ തുടരാനുള്ള മികച്ച വഴി.',
      'onboardingBody':
          'നിങ്ങളുടെ കൂട്ടുകാരെ കണ്ടെത്തി, പഠനത്തിന് കൂടുതൽ ഊർജം നൽകൂ.',
      'signInTitle': 'പോഡിലേക്ക് സ്വാഗതം.',
      'signInBody': 'സുരക്ഷിത മാജിക് ലിങ്കിനായി ഇമെയിൽ നൽകൂ.',
      'emailLabel': 'ഇമെയിൽ വിലാസം',
      'emailHint': 'you@example.com',
      'sendMagicLink': 'മാജിക് ലിങ്ക് അയയ്ക്കുക',
      'magicLinkSent':
          'സുരക്ഷിത സൈൻ-ഇൻ ലിങ്കിനായി നിങ്ങളുടെ ഇമെയിൽ പരിശോധിക്കൂ.',
      'demoMode': 'ഡെമോ മോഡ്',
      'demoModeDescription':
          'Supabase ക്രമീകരിച്ചിട്ടില്ല. ഈ ഡെമോയ്ക്കായി പുരോഗതി ലോക്കലായി സൂക്ഷിക്കും.',
      'homeTitle': 'ഇന്നത്തെ യാത്ര',
      'dashboardSubtitle': 'ചെറിയ സെഷനുകൾ. യഥാർത്ഥ മുന്നേറ്റം.',
      'dailyGoal': 'ദൈനംദിന ലക്ഷ്യം',
      'focusMinutes': 'ഫോക്കസ് മിനിറ്റുകൾ',
      'currentStreak': 'ദിവസ സ്ട്രീക്ക്',
      'points': 'പോഡ് പോയിന്റുകൾ',
      'findYourPod': 'നിങ്ങളുടെ പോഡ് കണ്ടെത്തൂ',
      'pods': 'പോഡുകൾ',
      'joined': 'ചേർന്നു',
      'join': 'ചേരുക',
      'studyRoom': 'സ്റ്റഡി റൂം',
      'startFocus': 'ഫോക്കസ് തുടങ്ങുക',
      'pause': 'താൽക്കാലികമായി നിർത്തുക',
      'resume': 'തുടരുക',
      'startBreak': 'ബ്രേക്ക് തുടങ്ങുക',
      'reset': 'റീസെറ്റ്',
      'focusSession': 'ഫോക്കസ് സെഷൻ',
      'breakSession': 'ബ്രേക്ക് സെഷൻ',
      'friends': 'സുഹൃത്തുക്കൾ',
      'connect': 'കണക്റ്റ്',
      'connected': 'കണക്റ്റ് ചെയ്തു',
      'notifications': 'അറിയിപ്പുകൾ',
      'markRead': 'വായിച്ചതായി അടയാളപ്പെടുത്തുക',
      'profile': 'പ്രൊഫൈൽ',
      'settings': 'ക്രമീകരണങ്ങൾ',
      'language': 'ഭാഷ',
      'reminders': 'സെഷൻ ഓർമ്മപ്പെടുത്തലുകൾ',
      'focusSounds': 'ഫോക്കസ് ശബ്ദങ്ങൾ',
      'save': 'സേവ്',
      'logout': 'ലോഗ് ഔട്ട്',
      'backToHome': 'ഹോമിലേക്ക് മടങ്ങുക',
      'invalidEmail': 'സാധുവായ ഇമെയിൽ നൽകുക.',
      'noNotifications': 'എല്ലാം കണ്ടുകഴിഞ്ഞു.',
      'focusComplete': 'ഫോക്കസ് പൂർത്തിയായി',
      'takeABreak': 'അടുത്ത റൗണ്ടിന് മുമ്പ് ചെറിയ ഇടവേള എടുക്കൂ.',
      'welcomeBack': 'വീണ്ടും സ്വാഗതം',
    },
    AppLanguage.kn: {
      'tagline': 'ಒಟ್ಟಿಗೆ ಓದಿ. ಇನ್ನಷ್ಟು ಮುಂದೆ ಹೋಗಿ.',
      'chooseLanguage': 'ನಿಮ್ಮ ಭಾಷೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ',
      'continueLabel': 'ಮುಂದುವರಿಸಿ',
      'onboardingTitle': 'ಫೋಕಸ್‌ನಲ್ಲಿ ಇರಲು ಉತ್ತಮ ಮಾರ್ಗ.',
      'onboardingBody':
          'ನಿಮ್ಮ ಜನರನ್ನು ಹುಡುಕಿ, ವೇಗ ಬೆಳೆಸಿ, ಓದುವುದು ಒಂಟಿಯಾಗದಂತೆ ಮಾಡಿ.',
      'signInTitle': 'ಪಾಡ್‌ಗೆ ಸ್ವಾಗತ.',
      'signInBody': 'ಸುರಕ್ಷಿತ ಮ್ಯಾಜಿಕ್ ಲಿಂಕ್‌ಗಾಗಿ ನಿಮ್ಮ ಇಮೇಲ್ ಬಳಸಿ.',
      'emailLabel': 'ಇಮೇಲ್ ವಿಳಾಸ',
      'emailHint': 'you@example.com',
      'sendMagicLink': 'ಮ್ಯಾಜಿಕ್ ಲಿಂಕ್ ಕಳುಹಿಸಿ',
      'magicLinkSent': 'ಸುರಕ್ಷಿತ ಸೈನ್-ಇನ್ ಲಿಂಕ್‌ಗಾಗಿ ನಿಮ್ಮ ಇಮೇಲ್ ಪರಿಶೀಲಿಸಿ.',
      'demoMode': 'ಡೆಮೋ ಮೋಡ್',
      'demoModeDescription':
          'Supabase ಸಂರಚಿಸಲಾಗಿಲ್ಲ. ಈ ಡೆಮೋಗಾಗಿ ನಿಮ್ಮ ಪ್ರಗತಿಯನ್ನು ಸ್ಥಳೀಯವಾಗಿ ಉಳಿಸಲಾಗುತ್ತದೆ.',
      'homeTitle': 'ಇಂದಿನ ಪಯಣ',
      'dashboardSubtitle': 'ಸಣ್ಣ ಸೆಷನ್‌ಗಳು. ನಿಜವಾದ ವೇಗ.',
      'dailyGoal': 'ದೈನಂದಿನ ಗುರಿ',
      'focusMinutes': 'ಫೋಕಸ್ ನಿಮಿಷಗಳು',
      'currentStreak': 'ದಿನಗಳ ಸ್ಟ್ರೀಕ್',
      'points': 'ಪಾಡ್ ಪಾಯಿಂಟ್‌ಗಳು',
      'findYourPod': 'ನಿಮ್ಮ ಪಾಡ್ ಹುಡುಕಿ',
      'pods': 'ಪಾಡ್‌ಗಳು',
      'joined': 'ಸೇರಿದ್ದಾರೆ',
      'join': 'ಸೇರಿ',
      'studyRoom': 'ಸ್ಟಡಿ ರೂಮ್',
      'startFocus': 'ಫೋಕಸ್ ಪ್ರಾರಂಭಿಸಿ',
      'pause': 'ವಿರಾಮ',
      'resume': 'ಮತ್ತೆ ಪ್ರಾರಂಭಿಸಿ',
      'startBreak': 'ಬ್ರೇಕ್ ಪ್ರಾರಂಭಿಸಿ',
      'reset': 'ರೀಸೆಟ್',
      'focusSession': 'ಫೋಕಸ್ ಸೆಷನ್',
      'breakSession': 'ಬ್ರೇಕ್ ಸೆಷನ್',
      'friends': 'ಸ್ನೇಹಿತರು',
      'connect': 'ಕನೆಕ್ಟ್',
      'connected': 'ಕನೆಕ್ಟ್ ಆಗಿದೆ',
      'notifications': 'ಅಧಿಸೂಚನೆಗಳು',
      'markRead': 'ಓದಿದಂತೆ ಗುರುತಿಸಿ',
      'profile': 'ಪ್ರೊಫೈಲ್',
      'settings': 'ಸೆಟ್ಟಿಂಗ್ಸ್',
      'language': 'ಭಾಷೆ',
      'reminders': 'ಸೆಷನ್ ರಿಮೈಂಡರ್‌ಗಳು',
      'focusSounds': 'ಫೋಕಸ್ ಸೌಂಡ್ಸ್',
      'save': 'ಉಳಿಸಿ',
      'logout': 'ಲಾಗ್ ಔಟ್',
      'backToHome': 'ಹೋಮ್‌ಗೆ ಹಿಂತಿರುಗಿ',
      'invalidEmail': 'ಮಾನ್ಯ ಇಮೇಲ್ ವಿಳಾಸ ನಮೂದಿಸಿ.',
      'noNotifications': 'ನೀವು ಎಲ್ಲವನ್ನೂ ನೋಡಿದ್ದೀರಿ.',
      'focusComplete': 'ಫೋಕಸ್ ಪೂರ್ಣಗೊಂಡಿದೆ',
      'takeABreak': 'ಮುಂದಿನ ರೌಂಡ್ ಮೊದಲು ಚಿಕ್ಕ ವಿರಾಮ ತೆಗೆದುಕೊಳ್ಳಿ.',
      'welcomeBack': 'ಮತ್ತೆ ಸ್ವಾಗತ',
    },
    AppLanguage.ta: {
      'tagline': 'ஒன்றாகப் படிப்போம். மேலும் முன்னேறுவோம்.',
      'chooseLanguage': 'உங்கள் மொழியைத் தேர்வு செய்யுங்கள்',
      'continueLabel': 'தொடரவும்',
      'onboardingTitle': 'கவனமாக இருக்க ஒரு சிறந்த வழி.',
      'onboardingBody':
          'உங்கள் நண்பர்களைக் கண்டுபிடித்து, படிப்பை தனிமையாக உணராமல் செய்யுங்கள்.',
      'signInTitle': 'பாடுக்கு வரவேற்கிறோம்.',
      'signInBody':
          'பாதுகாப்பான மேஜிக் லிங்கிற்கு உங்கள் மின்னஞ்சலைப் பயன்படுத்துங்கள்.',
      'emailLabel': 'மின்னஞ்சல் முகவரி',
      'emailHint': 'you@example.com',
      'sendMagicLink': 'மேஜிக் லிங்கை அனுப்பவும்',
      'magicLinkSent':
          'பாதுகாப்பான உள்நுழைவு இணைப்புக்காக உங்கள் மின்னஞ்சலைப் பார்க்கவும்.',
      'demoMode': 'டெமோ முறை',
      'demoModeDescription':
          'Supabase அமைக்கப்படவில்லை. இந்த டெமோவிற்காக உங்கள் முன்னேற்றம் உள்ளூரில் சேமிக்கப்படும்.',
      'homeTitle': 'இன்றைய பயணம்',
      'dashboardSubtitle': 'சிறிய அமர்வுகள். உண்மையான முன்னேற்றம்.',
      'dailyGoal': 'தினசரி இலக்கு',
      'focusMinutes': 'கவன நிமிடங்கள்',
      'currentStreak': 'நாள் தொடர்ச்சி',
      'points': 'பாட் புள்ளிகள்',
      'findYourPod': 'உங்கள் பாடைக் கண்டுபிடிக்கவும்',
      'pods': 'பாட்கள்',
      'joined': 'இணைந்தது',
      'join': 'இணையுங்கள்',
      'studyRoom': 'ஸ்டடி ரூம்',
      'startFocus': 'கவனத்தைத் தொடங்கு',
      'pause': 'இடைநிறுத்து',
      'resume': 'மீண்டும் தொடங்கு',
      'startBreak': 'இடைவேளை தொடங்கு',
      'reset': 'மீட்டமை',
      'focusSession': 'கவன அமர்வு',
      'breakSession': 'இடைவேளை அமர்வு',
      'friends': 'நண்பர்கள்',
      'connect': 'இணைக்கவும்',
      'connected': 'இணைக்கப்பட்டது',
      'notifications': 'அறிவிப்புகள்',
      'markRead': 'படித்ததாகக் குறிக்கவும்',
      'profile': 'சுயவிவரம்',
      'settings': 'அமைப்புகள்',
      'language': 'மொழி',
      'reminders': 'அமர்வு நினைவூட்டல்கள்',
      'focusSounds': 'கவன ஒலிகள்',
      'save': 'சேமி',
      'logout': 'வெளியேறு',
      'backToHome': 'முகப்புக்குத் திரும்பு',
      'invalidEmail': 'சரியான மின்னஞ்சல் முகவரியை உள்ளிடவும்.',
      'noNotifications': 'அனைத்தையும் பார்த்துவிட்டீர்கள்.',
      'focusComplete': 'கவனம் முடிந்தது',
      'takeABreak':
          'அடுத்த சுற்றுக்கு முன் சிறிய இடைவேளை எடுத்துக்கொள்ளுங்கள்.',
      'welcomeBack': 'மீண்டும் வரவேற்கிறோம்',
    },
  };
}

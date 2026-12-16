/* i18n — Arabic (default, RTL) and English (LTR) */
(function () {
  const DICT = {
    ar: {
      appTitle: 'توليد فيديوهات مجانا',
      appTagline: 'اكتب فكرتك… واخرج فيديو',
      voice_narrator: 'راوي', voice_man: 'رجل', voice_woman: 'امرأة', voice_cartoon: 'كرتوني',
      recScene: 'تسجيل صوت المشهد', recDone: 'تم التسجيل', recFailed: 'تعذر التسجيل', ttsPreview: 'سماع الصوت',
      captions: 'كابشن متزامن',
      bgOffice: 'مكتب', bgCity: 'مدينة ليلية', bgStudio: 'استوديو', bgSpace: 'فضاء', bgNature: 'طبيعة',
      camZoomIn: 'زوم داخل', camZoomOut: 'زوم خارج', camPanLeft: 'تحريك يسار', camPanRight: 'تحريك يمين', camStatic: 'ثابتة',
      charHost: 'المذيع', charGuest: 'الضيف', charNarrator: 'الراوي',
      promptLabel: 'فكرة الفيديو',
      promptPlaceholder: 'اكتب فكرة الفيديو في سطرين… مثال: ٣ نصائح تصور بيها فيديو بموبايلك، وابدأ من الضوء.',
      autoHint: 'هنقسم النص لمشاهد ونحسب المدة ونبرز الكلمة الأهم تلقائياً',
      generate: 'توليد الفيديو',
      save: 'حفظ الفيديو',
      again: 'فيديو جديد',
      advanced: 'متقدم',
      scenesTitle: 'المشاهد (تلقائية — عدّلها لو حبيت)',

      install: 'تثبيت',
      secScript: 'السكريبت',
      addScene: '+ مشهد',
      listen: 'استمع للسكريبت',
      ttsRate: 'سرعة القراءة',
      ttsHint: 'التعليق الصوتي للمعاينة فقط — للتصدير سجّل صوتك أو استخدم الموسيقى',
      secPreset: 'القالب',
      secRatio: 'المقاس',
      secSound: 'الصوت',
      music: 'موسيقى خلفية',
      volume: 'مستوى الصوت',
      recordVoice: 'تسجيل تعليق بصوتك',
      clearVoice: 'حذف التسجيل',
      voiceNone: 'لا يوجد تعليق مسجّل',
      voiceRecording: 'جاري التسجيل… اقرأ السكريبت بصوتك',
      voiceReady: 'تعليق مسجّل جاهز للمزج مع الفيديو',
      localNotice: 'كل المعالجة تحدث داخل متصفح هاتفك. لا يوجد خادم، ولا تُرفع نصوصك أو فيديوهاتك إلى أي مكان، ولا مفاتيح API مدفوعة.',
      footerNote: 'بدون خادم · بدون مفاتيح مدفوعة · يعمل أوفلاين',
      preview: 'معاينة',
      export: 'توليد وتحميل الفيديو',
      exporting: 'جاري تصدير الفيديو…',
      exportNote: 'أبقِ الشاشة مفتوحة ولا تغادر التطبيق حتى ينتهي التصدير.',
      cancel: 'إلغاء',
      share: 'حفظ / مشاركة',
      close: 'تم',
      sceneLabel: 'مشهد',
      duration: 'المدة',
      deleteScene: 'حذف',
      moveUp: 'تحريك لأعلى',
      moveDown: 'تحريك لأسفل',
      scenePlaceholder: 'اكتب نص المشهد… استخدم *نجمتين* لإبراز كلمة',
      emptyScript: 'اكتب مشهداً واحداً على الأقل قبل التصدير',
      doneTitle: 'الفيديو جاهز',
      doneNote: 'لو زر التحميل لم يعمل على الآيفون، استخدم زر المشاركة واحفظ الفيديو في الصور.',
      saved: 'تم الحفظ في مجلد التنزيلات',
      exportFailed: 'تعذّر التصدير على هذا المتصفح',
      exportCancelled: 'تم إلغاء التصدير',
      ttsUnsupported: 'التعليق الصوتي غير مدعوم على هذا المتصفح',
      noArabicVoice: 'لا يوجد صوت عربي مثبّت على هذا الجهاز — ثبّت حزمة صوت عربي من إعدادات الهاتف',
      offline: 'أنت أوفلاين — التطبيق يعمل من الذاكرة',
      online: 'تم الاتصال',
      installIosHint: 'للتثبيت على الآيفون: اضغط زر المشاركة في سفاري ثم «إضافة إلى الشاشة الرئيسية».',
      installDone: 'تم تثبيت التطبيق',
      micDenied: 'لم يتم السماح باستخدام الميكروفون',
      sizeLabel: 'حجم الملف',
      scenesWord: 'مشاهد',
      formatWebm: 'WebM',
      formatMp4: 'MP4',
      keepAwake: 'أبقِ الشاشة مفتوحة',
      sceneHint: 'كل مشهد يظهر بمدته الخاصة',
      musicOn: 'موسيقى',
      musicOff: 'بدون موسيقى',
      quality: 'جودة التصدير',
      qualityHint: 'أقل دقة = تصدير أسرع وأخف على الأجهزة الضعيفة',
      downloadApk: 'تحميل التطبيق للأندرويد (APK)',
      downloadApkNote: 'نسخة أصلية تُثبَّت على الهاتف وتعمل بدون متصفح',
      saveNative: 'حفظ في استوديو الهاتف',
      savedTo: 'تم الحفظ في'
    },
    en: {
      appTitle: 'Free Video Generator',
      appTagline: 'Type your idea… get a video',
      voice_narrator: 'Narrator', voice_man: 'Man', voice_woman: 'Woman', voice_cartoon: 'Cartoon',
      recScene: 'Record scene voice', recDone: 'Recorded', recFailed: 'Recording failed', ttsPreview: 'Hear voice',
      captions: 'Synced captions',
      bgOffice: 'Office', bgCity: 'City at night', bgStudio: 'Studio', bgSpace: 'Space', bgNature: 'Nature',
      camZoomIn: 'Zoom in', camZoomOut: 'Zoom out', camPanLeft: 'Pan left', camPanRight: 'Pan right', camStatic: 'Static',
      charHost: 'Host', charGuest: 'Guest', charNarrator: 'Narrator',
      promptLabel: 'Your video idea',
      promptPlaceholder: 'Describe your video in a line or two… e.g. 3 tips for filming with your phone, starting with light.',
      autoHint: 'Scenes, timing and the key word are handled for you',
      generate: 'Generate video',
      save: 'Save video',
      again: 'New video',
      advanced: 'Advanced',
      scenesTitle: 'Scenes (automatic — edit if you want)',
      install: 'Install',
      secScript: 'Script',
      addScene: '+ Scene',
      listen: 'Listen to script',
      ttsRate: 'Speech rate',
      ttsHint: 'Text-to-speech is for preview only — record your own voice or use music for the export',
      secPreset: 'Template',
      secRatio: 'Aspect',
      secSound: 'Audio',
      music: 'Background music',
      volume: 'Volume',
      recordVoice: 'Record a voice-over',
      clearVoice: 'Delete recording',
      voiceNone: 'No voice-over recorded',
      voiceRecording: 'Recording… read your script out loud',
      voiceReady: 'Voice-over recorded, will be mixed into the video',
      localNotice: 'Everything runs inside your phone browser. No server, no uploads, no paid API keys.',
      footerNote: 'No server · No paid keys · Works offline',
      preview: 'Preview',
      export: 'Generate & download video',
      exporting: 'Exporting video…',
      exportNote: 'Keep the screen on and stay in the app until the export finishes.',
      cancel: 'Cancel',
      share: 'Save / Share',
      close: 'Done',
      sceneLabel: 'Scene',
      duration: 'Duration',
      deleteScene: 'Delete',
      moveUp: 'Move up',
      moveDown: 'Move down',
      scenePlaceholder: 'Write this scene… wrap a word in *stars* to highlight it',
      emptyScript: 'Write at least one scene before exporting',
      doneTitle: 'Your video is ready',
      doneNote: 'If download does not work on iPhone, use Share and save the video to Photos.',
      saved: 'Saved to your downloads',
      exportFailed: 'This browser could not export the video',
      exportCancelled: 'Export cancelled',
      ttsUnsupported: 'Text-to-speech is not supported in this browser',
      noArabicVoice: 'No Arabic voice is installed on this device — add one in your phone settings',
      offline: 'You are offline — running from cache',
      online: 'Back online',
      installIosHint: 'To install on iPhone: tap Share in Safari, then “Add to Home Screen”.',
      installDone: 'App installed',
      micDenied: 'Microphone permission was not granted',
      sizeLabel: 'File size',
      scenesWord: 'scenes',
      formatWebm: 'WebM',
      formatMp4: 'MP4',
      keepAwake: 'Keep the screen on',
      sceneHint: 'Each scene plays for its own duration',
      musicOn: 'Music',
      musicOff: 'No music',
      quality: 'Export quality',
      qualityHint: 'Lower resolution exports faster and is lighter on slower phones',
      downloadApk: 'Download the Android app (APK)',
      downloadApkNote: 'A native build that installs on your phone and runs without a browser',
      saveNative: 'Save to phone gallery',
      savedTo: 'Saved to'
    }
  };

  let lang = 'ar';

  function t(key) {
    const d = DICT[lang] || DICT.ar;
    return Object.prototype.hasOwnProperty.call(d, key) ? d[key] : (DICT.ar[key] || key);
  }

  function apply(root) {
    const scope = root || document;
    scope.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      el.textContent = t(key);
    });
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.title = t('appTitle');
  }

  window.I18N = {
    get lang() { return lang; },
    set(l) {
      lang = DICT[l] ? l : 'ar';
      apply();
      document.dispatchEvent(new CustomEvent('langchange', { detail: { lang } }));
    },
    toggle() { this.set(lang === 'ar' ? 'en' : 'ar'); },
    t,
    apply,
    dir() { return lang === 'ar' ? 'rtl' : 'ltr'; }
  };
})();

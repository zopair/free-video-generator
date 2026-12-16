# بحث المصادر: مكتبات GitHub المرشّحة

> كل الأرقام مأخوذة من GitHub API في **16 ديسمبر 2026** (النجوم، آخر دفع، الرخصة كما يكتشفها GitHub من ملف LICENSE).

## الشرط الحاكم

MIT أو Apache-2.0 أو BSD فقط، بلا اشتراك ولا مفاتيح مدفوعة، ويعمل بالكامل داخل المتصفح (Zero-Backend).

## النتيجة العملية

المنتج النهائي **بلا أي مكتبة JavaScript خارجية**: الرسوميات والتحريك والنص العربي على Canvas 2D، والموسيقى على Web Audio API، والتعليق الصوتي على Web Speech API، والتصدير على MediaRecorder. الأصول الخارجية الوحيدة هي خطان بترخيص SIL OFL 1.1 (مجاني للاستخدام التجاري) من مستودع Google Fonts.

## الجدول

| المستودع | النجوم | آخر دفع | الرخصة | الدور | القرار | السبب |
|---|---|---|---|---|---|---|
| [mrdoob/three.js](https://github.com/mrdoob/three.js) | 121,333 | 2026-12-16 | MIT | رسوميات 3D | لم يُعتمد | المشروع 2D/kinetic typography؛ إضافة 600KB+ WebGL لا تخدم الهدف وتثقل التحميل على الهاتف. |
| [remotion-dev/remotion](https://github.com/remotion-dev/remotion) | 79,736 | 2026-12-16 | NOASSERTION | فيديو برمجي | مرفوض | رخصة شركة (NOASSERTION) تتطلب ترخيصاً تجارياً فوق حد معين، ويحتاج Node/React. |
| [juliangarnier/anime](https://github.com/juliangarnier/anime) | 75,924 | 2026-12-08 | MIT | محرك تحريك | لم يُعتمد | محركنا الخاص على Canvas 2D يكفي ويكون حتمياً بالإطار (نفس اللقطة في المعاينة والتصدير)، وإضافة 60KB+ لميزات مكتوبة أصلاً في ~200 سطر غير مبررة. |
| [mozilla/pdf.js](https://github.com/mozilla/pdf.js) | 54,288 | 2026-12-15 | Apache-2.0 | PDF | خارج النطاق | لا علاقة له بالمهمة (ذُكر للتحقق من منهجية الفحص). |
| [pixijs/pixijs](https://github.com/pixijs/pixijs) | 49,145 | 2026-12-15 | MIT | رسوميات WebGL | لم يُعتمد | محرك WebGL ممتاز لكن لا حاجة له؛ نص عربي على Canvas 2D أبسط وأخف. |
| [motiondivision/motion](https://github.com/motiondivision/motion) | 36,708 | 2026-12-15 | MIT | تحريك | لم يُعتمد | موجّه لـ React/DOM؛ التصدير يحتاج رسم Canvas مباشر. |
| [greensock/GSAP](https://github.com/greensock/GSAP) | 32,355 | 2026-11-04 | none | تحريك | مرفوض | رخصة مخصّصة (GreenSock) وليست MIT/Apache/BSD؛ GitHub لا يكتشف رخصة معيارية. |
| [goldfire/howler.js](https://github.com/goldfire/howler.js) | 25,489 | 2025-11-23 | MIT | تشغيل صوت | لم يُعتمد | لا نستخدم ملفات صوت؛ كل شيء مُولَّد رقمياً. |
| [processing/p5.js](https://github.com/processing/p5.js) | 24,542 | 2026-12-14 | LGPL-2.1 | رسوميات | مرفوض | رخصة LGPL-2.1 خارج شرط MIT/Apache/BSD. |
| [ffmpegwasm/ffmpeg.wasm](https://github.com/ffmpegwasm/ffmpeg.wasm) | 18,038 | 2026-09-29 | MIT | تحويل فيديو | مرفوض | النواة GPL وحجمها ~30MB؛ يخالف شرط الرخصة والحجم، وغير لازم لأن MediaRecorder يصدّر مباشرة. |
| [mattboldt/typed.js](https://github.com/mattboldt/typed.js) | 16,284 | 2026-01-25 | NOASSERTION | تأثير كتابة | لم يُعتمد | تأثير بسيط ننفذه داخلياً؛ والرخصة غير مكتشفة كمعيارية على GitHub. |
| [konvajs/konva](https://github.com/konvajs/konva) | 15,268 | 2026-12-09 | NOASSERTION | رسوميات Canvas | لم يُعتمد | GitHub لا يكتشف رخصة معيارية (NOASSERTION)؛ تجنّباً لأي التباس ترخيصي. |
| [Tonejs/Tone.js](https://github.com/Tonejs/Tone.js) | 15,064 | 2026-12-15 | MIT | صوت | لم يُعتمد | موسيقانا تُولَّد بـ Web Audio API مباشرة؛ Tone.js يضيف حجماً لمقابل بسيط. |
| [rhasspy/piper](https://github.com/rhasspy/piper) | 11,348 | 2025-08-26 | MIT | TTS محلي | مرفوض | يحتاج تنزيل موديلات عصبية (عشرات الميغابايتات) — ممنوع بدون موافقة Aly الصريحة، والمستودع مؤرشف. |
| [Vanilagy/mediabunny](https://github.com/Vanilagy/mediabunny) | 7,658 | 2026-12-15 | MPL-2.0 | أدوات وسائط | مرفوض | رخصة MPL-2.0 خارج شرط MIT/Apache/BSD. |
| [muaz-khan/RecordRTC](https://github.com/muaz-khan/RecordRTC) | 6,913 | 2024-05-13 | MIT | تسجيل | لم يُعتمد | آخر تحديث 2024؛ MediaRecorder الأصلي يغطي الحاجة. |
| [spite/ccapture.js](https://github.com/spite/ccapture.js) | 3,786 | 2026-10-13 | MIT | تسجيل Canvas | لم يُعتمد | صُمم لتقاط إطارات ثابتة بسرعة؛ نحتاج تسجيلاً بالزمن الحقيقي مع صوت، وهو ما يفعله MediaRecorder. |
| [Vanilagy/mp4-muxer](https://github.com/Vanilagy/mp4-muxer) | 621 | 2025-09-21 | MIT | تجميع MP4 | بديل جاهز | MIT ونشط، لكن MediaRecorder في المتصفح ينتج MP4 مباشرة على Chrome 159 وSafari، فلا حاجة للتجميع اليدوي حالياً. |
| [Vanilagy/webm-muxer](https://github.com/Vanilagy/webm-muxer) | 341 | 2025-07-03 | MIT | تجميع WebM | بديل جاهز | نفس السبب؛ MediaRecorder يكفي. |
| [diffusionstudio/piper-wasm](https://github.com/diffusionstudio/piper-wasm) | 9 | 2024-07-05 | none | TTS في المتصفح | مرفوض | 9 نجوم، بلا رخصة، آخر تحديث 2024. |

## واجهات المتصفح المستخدمة (بلا مستودع ولا رخصة)

- **Canvas 2D** — الرسم والتحريك والنص العربي (تشكيل الحروف يتم داخل المتصفح).
- **Web Audio API** — توليد الموسيقى والمؤثرات رقمياً، وخلط التعليق الصوتي.
- **Web Speech API** — تحويل النص إلى كلام مجاناً بأصوات النظام (بلا مفتاح ولا خادم).
- **MediaRecorder + canvas.captureStream** — تسجيل الفيديو والصوت وتصديرهما كملف.
- **Service Worker + Web App Manifest** — التثبيت على الشاشة الرئيسية والعمل أوفلاين.

## الخطوط

| الخط | المصدر | الرخصة |
|---|---|---|
| Cairo (متغيّر) | [google/fonts/ofl/cairo](https://github.com/google/fonts/tree/main/ofl/cairo) | SIL Open Font License 1.1 |
| Amiri | [google/fonts/ofl/amiri](https://github.com/google/fonts/tree/main/ofl/amiri) | SIL Open Font License 1.1 |

الخطان مُجزَّآن (subset) إلى المحارف العربية واللاتينية الأساسية لتقليل الحجم، وترخيص OFL يسمح بالتضمين والاستخدام التجاري.

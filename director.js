/* director.js — procedural shot planner (no DOM, no network, no dependencies).
   Turns a script into a deterministic shot list: duration split, background,
   Fluent Emoji 3D object binding, character + state, camera move, transition,
   caption word timings and impact beats. Same input always gives the same plan,
   so the preview and the exported video match frame for frame. */
(function () {
  'use strict';

  var OBJECTS = ['rocket', 'money_bag', 'mobile_phone', 'light_bulb', 'shield', 'alarm_clock', 'microphone',
    'red_heart', 'star', 'chart_increasing', 'shopping_cart', 'laptop', 'camera', 'books', 'graduation_cap',
    'trophy', 'party_popper', 'fire', 'sparkles', 'speech_balloon', 'check_mark_button', 'megaphone',
    'gem_stone', 'globe_showing_americas', 'calendar', 'envelope', 'locked', 'handshake', 'crown',
    'crystal_ball', 'wrapped_gift'];

  var KEYWORDS = [
    [/فلوس|مال|أرباح|ربح|جنيه|دولار|price|money|income|revenue/i, 'money_bag'],
    [/صاروخ|انطلاق|نمو سريع|launch|scale fast/i, 'rocket'],
    [/فكرة|ابتكار|اكتشاف|idea|innovation/i, 'light_bulb'],
    [/هاتف|موبايل|تطبيق|phone|app\b/i, 'mobile_phone'],
    [/حماية|أمان|درع|أمّن|secure|safety/i, 'shield'],
    [/وقت|ساعة|دقيقة|موعد|deadline|time/i, 'alarm_clock'],
    [/صوت|ميكروفون|تسجيل|بث|podcast|record/i, 'microphone'],
    [/حب|قلب|مشاعر|love|heart/i, 'red_heart'],
    [/نجم|نجاح|نجمة|star|success/i, 'star'],
    [/رسم بياني|أرقام|إحصائيات|نمو|مبيعات|chart|growth|sales/i, 'chart_increasing'],
    [/تسوق|شراء|سلة|طلب|shop|buy|cart/i, 'shopping_cart'],
    [/لابتوب|كمبيوتر|شاشة|كود|laptop|computer|code/i, 'laptop'],
    [/تصوير|كاميرا|فيديو|camera|video/i, 'camera'],
    [/كتاب|تعلم|دراسة|درس|book|learn|course/i, 'books'],
    [/شهادة|تخرج|جامعة|degree|graduate/i, 'graduation_cap'],
    [/جائزة|كأس|فوز|أول|award|win|prize/i, 'trophy'],
    [/احتفال|حفلة|عيد|celebrate|party/i, 'party_popper'],
    [/حماس|نار|قوي|fire|strong/i, 'fire'],
    [/سحر|لمعان|مميز|magic|premium/i, 'sparkles'],
    [/كلام|حوار|رسالة|say|talk|message/i, 'speech_balloon'],
    [/جاهز|تم|صح|موافق|ready|done|ok/i, 'check_mark_button'],
    [/إعلان|تسويق|دعاية|advert|marketing|promo/i, 'megaphone'],
    [/كنز|ثمين|قيمة|value|treasure/i, 'gem_stone'],
    [/عالم|دولي|كون|world|global/i, 'globe_showing_americas'],
    [/خطة|جدول|موعد نهائي|plan|schedule/i, 'calendar'],
    [/رسالة|بريد|تواصل|email|contact/i, 'envelope'],
    [/سر|خاص|مغلق|secret|private|locked/i, 'locked'],
    [/شراكة|اتفاق|صفقة|deal|partner/i, 'handshake'],
    [/قائد|ملك|أفضل|leader|king|best/i, 'crown'],
    [/مستقبل|توقع|رؤية|future|vision|forecast/i, 'crystal_ball'],
    [/هدية|مكافأة|gift|reward|bonus/i, 'wrapped_gift']
  ];

  var BACKGROUNDS = {
    podcast:  { label: 'بودكاست نيون', grad: ['#0a0a10', '#18131f', '#2a1c30'], glow: [0xffd166, 0xff6ec7], grid: 0, mood: 'neon' },
    startup:  { label: 'مكتب ستارت أب', grad: ['#0d1420', '#1b2b3d', '#2b4157'], glow: [0xffd9a0, 0x6ea8ff], grid: 0, mood: 'office' },
    space:    { label: 'فضاء الذكاء', grad: ['#02030a', '#0a1030', '#181046'], glow: [0x7ee8fa, 0x9b7bff], grid: 1, mood: 'ai' },
    luxury:   { label: 'أسود وذهبي', grad: ['#0a0805', '#171208', '#241a0c'], glow: [0xffd479, 0xfff3cf], grid: 0, mood: 'gold' },
    bright:   { label: 'تعليمي مشرق', grad: ['#12202c', '#1d3b4d', '#2a5570'], glow: [0xbdf0ff, 0xffffff], grid: 0, mood: 'edu' },
    nature:   { label: 'طبيعة هادية', grad: ['#04100c', '#0e2a1d', '#1d3f2c'], glow: [0xbdf7c4, 0xffe9a8], grid: 0, mood: 'calm' },
    news:     { label: 'استوديو إخباري', grad: ['#080b14', '#111a2e', '#1c2b47'], glow: [0xff5a5a, 0x8fb4ff], grid: 0, mood: 'breaking' },
    minimal:  { label: 'منتج بسيط', grad: ['#0b0b0d', '#15151a', '#202028'], glow: [0xffffff, 0x9fd8ff], grid: 0, mood: 'minimal' }
  };

  var BG_ORDER = ['podcast', 'startup', 'space', 'luxury', 'bright', 'nature', 'news', 'minimal'];
  var CAMERAS = ['zoomIn', 'panRight', 'zoomOut', 'push', 'panLeft', 'orbit'];
  var TRANSITIONS = ['cross-dissolve', 'flash-zoom', 'slide-blur', 'whip-pan', 'zoom-punch', 'fade-white'];
  var STATES = ['talking', 'pointing', 'thinking', 'smiling', 'greeting'];

  var CHARS = { host: 'char_man', guest: 'char_woman', narrator: 'char_person', child: 'char_child', elder: 'char_older_person' };

  // words that get the gold/cyan glow and an impact beat
  var GLOW = [
    /[0-9\u0660-\u0669]/, /مجان/, /سر/, /خطوة/, /تحذير/, /ابدأ|ابدا|start/i, /أول|اول|only/i, /الآن|الان|now/i
  ];

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  function splitWords(text) {
    return String(text || '').split(/\s+/).filter(function (w) { return w.length > 0; });
  }

  function isGlow(w) {
    for (var i = 0; i < GLOW.length; i++) if (GLOW[i].test(w)) return true;
    return false;
  }

  function objectsFor(text) {
    var out = [];
    for (var i = 0; i < KEYWORDS.length && out.length < 2; i++) {
      if (KEYWORDS[i][0].test(text) && out.indexOf(KEYWORDS[i][1]) === -1) out.push(KEYWORDS[i][1]);
    }
    return out;
  }

  function stateFor(text) {
    if (/[؟?]/.test(text)) return 'thinking';
    if (/مرحبا|أهلا|اهلا|هاي|hello|welcome/i.test(text)) return 'greeting';
    if (/[!]/.test(text) || /ابدأ|ابدا|اشترك|اطلب|احجز/i.test(text)) return 'pointing';
    if (/شكرا|مبروك|رائع|جميل|congrat|great/i.test(text)) return 'smiling';
    return 'talking';
  }

  // word timings weighted by character length so long words stay on screen longer
  function wordTimings(words, dur) {
    var total = 0, i;
    var lens = words.map(function (w) { total += Math.max(2, w.length); return Math.max(2, w.length); });
    var t = 0, out = [];
    for (i = 0; i < words.length; i++) {
      var d = dur * (lens[i] / (total || 1));
      out.push({ w: words[i], t0: t, t1: t + d, glow: isGlow(words[i]) });
      t += d;
    }
    return out;
  }

  function pick(list, i, seed) {
    var r = mulberry32(hash(String(seed) + '|' + i));
    return list[Math.floor(r() * list.length) % list.length];
  }

  function plan(state) {
    var scenes = (state && state.scenes) || [];
    var seed = (state && state.seed) || 1;
    var shots = [];
    var acc = 0;
    var fallbackCam = 0, fallbackTr = 0;

    for (var i = 0; i < scenes.length; i++) {
      var sc = scenes[i] || {};
      var text = sc.text || sc.line || '';
      var words = splitWords(text);
      var dur = Math.max(1.1, Number(sc.duration) || 3);
      var ov = sc.override || {};
      var bg = ov.bg || sc.background || BG_ORDER[i % BG_ORDER.length];
      if (!BACKGROUNDS[bg]) bg = BG_ORDER[i % BG_ORDER.length];

      var charKey = ov.char || (sc.characters && sc.characters[0]) || Object.keys(CHARS)[i % 3];
      var slug = CHARS[charKey] || CHARS.host;

      var objects = ov.objects || objectsFor(text);
      var cam = ov.camera || sc.camera;
      if (!cam || CAMERAS.indexOf(cam) === -1) cam = CAMERAS[(i + fallbackCam) % CAMERAS.length];
      var tr = ov.transition || TRANSITIONS[(i + fallbackTr) % TRANSITIONS.length];

      var timings = wordTimings(words, dur);
      var beats = [];
      for (var k = 0; k < timings.length; k++) if (timings[k].glow) beats.push(timings[k].t0);

      shots.push({
        i: i,
        text: text,
        words: timings,
        start: acc,
        dur: dur,
        bg: bg,
        bgKind: BACKGROUNDS[bg],
        char: slug,
        charKey: charKey,
        state: ov.state || stateFor(text),
        objects: objects.map(function (o, n) {
          return { slug: o, at: n === 0 ? 0.14 : 0.52, size: n === 0 ? 0.30 : 0.20 };
        }),
        camera: cam,
        transition: tr,
        beats: beats,
        voice: sc.voice || 'narrator'
      });
      acc += dur;
    }
    return { shots: shots, total: acc, seed: seed };
  }

  function shotAt(planObj, t) {
    var shots = planObj.shots;
    if (!shots.length) return null;
    for (var i = 0; i < shots.length; i++) {
      var s = shots[i];
      if (t < s.start + s.dur) {
        return { shot: s, local: Math.max(0, Math.min(1, (t - s.start) / s.dur)), index: i };
      }
    }
    var last = shots[shots.length - 1];
    return { shot: last, local: 1, index: shots.length - 1 };
  }

  function key(state) {
    var scenes = (state && state.scenes) || [];
    return scenes.map(function (s) {
      return [s.text || s.line, s.duration, s.background, (s.characters || []).join('+'), s.camera,
        JSON.stringify(s.override || {})].join('~');
    }).join('|');
  }

  /* ---------------- Scene Specification (no drawing here) ---------------- */

  var TEMPLATES = ['product', 'character', 'photo', 'kinetic'];

  var PALETTES = {
    product:   { grad: ['#0a0d14', '#131a26', '#1d2735'], glow: [0xffd166, 0x7ee8fa], accent: 0xffd166, ink: 0xffffff, soft: 0x9fb3c8 },
    character: { grad: ['#081018', '#122234', '#1b3149'], glow: [0x7ee8fa, 0xffb4d0], accent: 0x7ee8fa, ink: 0xffffff, soft: 0xa8bccf },
    photo:     { grad: ['#0b0b0d', '#15151a', '#202028'], glow: [0xff9a4d, 0xffd166], accent: 0xffb066, ink: 0xffffff, soft: 0xc9c2b8 },
    kinetic:   { grad: ['#05060a', '#0d1020', '#161a30'], glow: [0xffd166, 0xff5ea8], accent: 0xffd166, ink: 0xffffff, soft: 0x9aa3b8 }
  };

  function firstSentence(text) {
    var t = String(text || '').trim();
    var m = t.split(/[.!؟?\n]/).filter(function (x) { return x.trim(); });
    return (m[0] || t).trim();
  }

  function copyFor(text, tpl) {
    var full = String(text || '').trim();
    var title = firstSentence(full);
    var words = title.split(/\s+/);
    if (words.length > 6) title = words.slice(0, 6).join(' ');
    var support = full.slice(title.length).replace(/^[\s.!؟?]+/, '').trim();
    if (support.length > 90) support = support.slice(0, 88) + '…';
    var cta = tpl === 'product' ? 'اطلب الآن' : tpl === 'kinetic' ? 'ابدأ دلوقتي' : 'اعرف أكتر';
    return { title: title, support: support, cta: cta, caption: full };
  }

  function templateFor(shot, state, index) {
    if (state && state.template && TEMPLATES.indexOf(state.template) !== -1) return state.template;
    if (shot.override && TEMPLATES.indexOf(shot.override.template) !== -1) return shot.override.template;
    return TEMPLATES[index % TEMPLATES.length];
  }

  function specs(state) {
    var p = plan(state);
    return p.shots.map(function (shot, i) {
      var tpl = templateFor(shot, state, i);
      var pal = PALETTES[tpl];
      var copy = copyFor(shot.text, tpl);
      var timeline = [];
      // title in
      timeline.push({ at: 0.05, dur: 0.55, target: 'title', from: { y: 60, a: 0 }, to: { y: 0, a: 1 }, ease: 'out' });
      if (copy.support) timeline.push({ at: 0.30, dur: 0.50, target: 'support', from: { y: 40, a: 0 }, to: { y: 0, a: 1 }, ease: 'out' });
      timeline.push({ at: 0.55, dur: 0.45, target: 'cta', from: { s: 0.6, a: 0 }, to: { s: 1, a: 1 }, ease: 'back' });
      if (tpl === 'character') {
        timeline.push({ at: 0.10, dur: 0.60, target: 'figure', from: { y: 70, a: 0 }, to: { y: 0, a: 1 }, ease: 'out' });
      } else if (tpl === 'product') {
        timeline.push({ at: 0.15, dur: 0.60, target: 'hero', from: { s: 0.7, a: 0 }, to: { s: 1, a: 1 }, ease: 'back' });
        timeline.push({ at: 0.45, dur: 0.45, target: 'lowerThird', from: { x: -220, a: 0 }, to: { x: 0, a: 1 }, ease: 'out' });
      } else if (tpl === 'kinetic') {
        timeline.push({ at: 0.0, dur: 0.7, target: 'mask', from: { w: 0 }, to: { w: 1 }, ease: 'out' });
        timeline.push({ at: 0.15, dur: 0.5, target: 'shape', from: { r: 0, a: 0 }, to: { r: 1, a: 1 }, ease: 'out' });
      } else if (tpl === 'photo') {
        timeline.push({ at: 0.0, dur: 1.0, target: 'photo', from: { s: 1.02 }, to: { s: 1.12 }, ease: 'linear' });
        timeline.push({ at: 0.40, dur: 0.50, target: 'lowerThird', from: { x: -200, a: 0 }, to: { x: 0, a: 1 }, ease: 'out' });
      }
      return {
        i: i,
        template: tpl,
        start: shot.start,
        duration: shot.dur,
        palette: pal,
        copy: copy,
        source: {
          text: shot.text,
          photo: null,
          object: (shot.objects && shot.objects[0]) ? shot.objects[0].slug : null,
          character: shot.char,
          pose: shot.state === 'thinking' ? 'thinking' : shot.state === 'pointing' ? 'pointing' : 'talking'
        },
        camera: shot.camera,
        transition: shot.transition,
        layers: {
          background: { kind: tpl, grad: pal.grad, glow: pal.glow, grid: tpl === 'kinetic' ? 1 : 0 },
          environment: { particles: tpl === 'photo' ? 10 : 26, depth: true },
          subject: { kind: tpl === 'character' ? 'figure' : tpl === 'photo' ? 'photo' : 'hero' },
          graphic: { cards: tpl === 'product' ? ['lowerThird'] : tpl === 'kinetic' ? ['shape'] : ['badge'] },
          typography: { title: copy.title, support: copy.support, cta: copy.cta },
          finishing: { vignette: true, grade: tpl === 'photo' ? 'warm' : 'cinematic', transition: shot.transition }
        },
        timeline: timeline
      };
    });
  }

  window.Director = {
    plan: plan, specs: specs, shotAt: shotAt, key: key,
    TEMPLATES: TEMPLATES, PALETTES: PALETTES,
    OBJECTS: OBJECTS, BACKGROUNDS: BACKGROUNDS, BG_ORDER: BG_ORDER,
    CAMERAS: CAMERAS, TRANSITIONS: TRANSITIONS, STATES: STATES, CHARS: CHARS,
    objectsFor: objectsFor, stateFor: stateFor, isGlow: isGlow
  };
})();

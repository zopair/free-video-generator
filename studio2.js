/* Cinematic scene engine — PixiJS 8 (MIT) with Fluent Emoji 3D artwork (MIT).
   Real 3D artwork, depth-blurred gradient backgrounds, bokeh, smooth camera,
   scene transitions and a frosted-glass karaoke caption. Falls back gracefully. */
(function () {
  const ASSET_BASE = 'assets/emoji3d/';
  const CHAR_FILES = { host: 'char_man', guest: 'char_woman', narrator: 'char_person' };
  const OBJECTS = ['rocket','money_bag','mobile_phone','light_bulb','shield','alarm_clock','microphone','red_heart',
    'star','chart_increasing','shopping_cart','laptop','camera','books','graduation_cap','trophy','party_popper',
    'fire','sparkles','speech_balloon','check_mark_button','megaphone','gem_stone','globe_showing_americas',
    'calendar','envelope','locked','handshake','crown','crystal_ball','wrapped_gift'];
  const KEYWORDS = [
    [/فلوس|مال|أرباح|ربح|جنيه|دولار|price|money/i, 'money_bag'],
    [/صاروخ|انطلاق|نمو سريع|launch/i, 'rocket'],
    [/فكرة|ابتكار|اكتشاف|idea/i, 'light_bulb'],
    [/هاتف|موبايل|تطبيق|phone/i, 'mobile_phone'],
    [/حماية|أمان|درع|أمّن/i, 'shield'],
    [/وقت|ساعة|دقيقة|موعد/i, 'alarm_clock'],
    [/صوت|ميكروفون|تسجيل|بث/i, 'microphone'],
    [/حب|قلب|مشاعر/i, 'red_heart'],
    [/نجم|نجاح|نجمة/i, 'star'],
    [/رسم بياني|أرقام|إحصائيات|نمو|مبيعات/i, 'chart_increasing'],
    [/تسوق|شراء|سلة|طلب/i, 'shopping_cart'],
    [/لابتوب|كمبيوتر|شاشة|كود/i, 'laptop'],
    [/تصوير|كاميرا|فيديو/i, 'camera'],
    [/كتاب|تعلم|دراسة|درس/i, 'books'],
    [/شهادة|تخرج|جامعة/i, 'graduation_cap'],
    [/جائزة|كأس|فوز|أول/i, 'trophy'],
    [/احتفال|حفلة|عيد/i, 'party_popper'],
    [/حماس|نار|قوي/i, 'fire'],
    [/سحر|لمعان|مميز/i, 'sparkles'],
    [/كلام|حوار|رسالة/i, 'speech_balloon'],
    [/جاهز|تم|صح|موافق/i, 'check_mark_button'],
    [/إعلان|تسويق|دعاية/i, 'megaphone'],
    [/كنز|ثمين|قيمة/i, 'gem_stone'],
    [/عالم|دولي|كون/i, 'globe_showing_americas'],
    [/خطة|جدول|موعد نهائي/i, 'calendar'],
    [/رسالة|بريد|تواصل/i, 'envelope'],
    [/سر|خاص|مغلق/i, 'locked'],
    [/شراكة|اتفاق|صفقة/i, 'handshake'],
    [/قائد|ملك|أفضل/i, 'crown'],
    [/مستقبل|توقع|رؤية/i, 'crystal_ball'],
    [/هدية|مكافأة/i, 'wrapped_gift']
  ];
  const BACKGROUNDS = {
    office:   { grad: ['#0d1420', '#1b2b3d', '#2b4157'], glow: [0xffd9a0, 0x6ea8ff], kind: 'startup' },
    city:     { grad: ['#05070f', '#141b3a', '#2a2250'], glow: [0xff9ad5, 0x7aa2ff], kind: 'neon' },
    studio:   { grad: ['#0a0a10', '#18131f', '#2a1c30'], glow: [0xffd166, 0xff6ec7], kind: 'podcast' },
    space:    { grad: ['#02030a', '#0a1030', '#181046'], glow: [0x7ee8fa, 0x9b7bff], kind: 'ai-grid' },
    nature:   { grad: ['#04100c', '#0e2a1d', '#1d3f2c'], glow: [0xbdf7c4, 0xffe9a8], kind: 'calm' },
    luxury:   { grad: ['#0a0805', '#171208', '#241a0c'], glow: [0xffd479, 0xfff3cf], kind: 'gold' },
    bright:   { grad: ['#12202c', '#1d3b4d', '#2a5570'], glow: [0xbdf0ff, 0xffffff], kind: 'edu' },
    news:     { grad: ['#080b14', '#111a2e', '#1c2b47'], glow: [0xff5a5a, 0x8fb4ff], kind: 'breaking' }
  };
  const BG_ORDER = ['podcast', 'startup', 'space', 'luxury', 'bright', 'nature', 'news', 'minimal'];

  let app = null, ready = false, W = 0, H = 0;
  const tex = {};
  let cur = null, prev = null, curKey = '', lastLocal = 0;
  let radialTex = null, vignetteTex = null;
  const gradCache = {};

  function canvasTex(w, h, paint) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    paint(c.getContext('2d'), w, h);
    return PIXI.Texture.from(c);
  }
  function radial() {
    if (radialTex) return radialTex;
    radialTex = canvasTex(128, 128, (g, w, h) => {
      const grd = g.createRadialGradient(w/2, h/2, 0, w/2, h/2, w/2);
      grd.addColorStop(0, 'rgba(255,255,255,1)');
      grd.addColorStop(0.5, 'rgba(255,255,255,0.35)');
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
    });
    return radialTex;
  }
  function vignette() {
    if (vignetteTex) return vignetteTex;
    vignetteTex = canvasTex(256, 256, (g, w, h) => {
      const grd = g.createRadialGradient(w/2, h/2, w*0.25, w/2, h/2, w*0.72);
      grd.addColorStop(0, 'rgba(0,0,0,0)');
      grd.addColorStop(1, 'rgba(0,0,0,0.55)');
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
    });
    return vignetteTex;
  }
  function gradient(name) {
    const bg = BACKGROUNDS[name] || BACKGROUNDS.office;
    const key = name + '|' + bg.kind;
    if (gradCache[key]) return gradCache[key];
    const t = canvasTex(128, 512, (g, w, h) => {
      const grd = g.createLinearGradient(0, 0, w * 0.5, h);
      bg.grad.forEach((c, i) => grd.addColorStop(i / (bg.grad.length - 1), c));
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
      // subtle depth bands for a cinematic floor
      const floor = g.createLinearGradient(0, h * 0.62, 0, h);
      floor.addColorStop(0, 'rgba(255,255,255,0.05)');
      floor.addColorStop(1, 'rgba(0,0,0,0.35)');
      g.fillStyle = floor; g.fillRect(0, h * 0.62, w, h * 0.38);
    });
    gradCache[key] = t;
    return t;
  }

  async function init(_ignored, w, h) {
    if (app || !window.PIXI) return ready;
    try {
      // own canvas: the app's visible canvas is already bound to a 2D context
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      app = new PIXI.Application();
      await app.init({ canvas: cv, width: w, height: h, backgroundAlpha: 0, antialias: true, resolution: 1, autoDensity: false, preference: 'webgl', preserveDrawingBuffer: true });
      W = w; H = h;
      const jobs = [];
      Object.keys(CHAR_FILES).forEach((k) => jobs.push(load(CHAR_FILES[k])));
      OBJECTS.forEach((o) => jobs.push(load(o)));
      await Promise.all(jobs);
      ready = !!(tex.char_man || tex.char_person);
    } catch (e) { window.__s2err = (e && (e.stack || e.message)) || String(e); ready = false; }
    return ready;
  }
  async function load(slug) {
    if (tex[slug]) return tex[slug];
    try { tex[slug] = await PIXI.Assets.load(ASSET_BASE + slug + '.png'); } catch (e) { tex[slug] = null; }
    return tex[slug];
  }

  function resize(w, h) {
    if (!app || (w === W && h === H)) return;
    W = w; H = h; app.renderer.resize(w, h); curKey = '';
  }

  function buildBackground(kindName) {
    const bg = BACKGROUNDS[kindName] || BACKGROUNDS.office;
    const root = new PIXI.Container();
    const base = new PIXI.Sprite(gradient(kindName));
    base.width = W * 1.1; base.height = H * 1.1; base.x = -W * 0.05; base.y = -H * 0.05;
    root.addChild(base);
    const blobs = new PIXI.Container();
    for (let i = 0; i < 4; i++) {
      const b = new PIXI.Sprite(radial());
      b.anchor.set(0.5);
      b.tint = bg.glow[i % 2];
      b.width = W * (0.8 + i * 0.22); b.height = b.width;
      b.x = W * (0.2 + 0.25 * i); b.y = H * (0.18 + 0.2 * i);
      b.alpha = 0.22 - i * 0.04;
      b.blendMode = 'add';
      blobs.addChild(b);
    }
    blobs.filters = [new PIXI.BlurFilter({ strength: 40 })];
    root.addChild(blobs);
    if (bg.kind === 'ai-grid') {
      const g = new PIXI.Graphics();
      g.strokeStyle = { width: 1, color: 0x7ee8fa, alpha: 0.18 };
      for (let i = 1; i < 9; i++) { g.moveTo(0, H * i / 9); g.lineTo(W, H * i / 9); }
      for (let i = 1; i < 7; i++) { g.moveTo(W * i / 7, 0); g.lineTo(W * i / 7, H); }
      g.stroke();
      root.addChild(g);
    }
    const vig = new PIXI.Sprite(vignette());
    vig.width = W; vig.height = H;
    root.addChild(vig);
    return root;
  }

  function keywordObject(line) {
    for (const [re, slug] of KEYWORDS) if (re.test(line || '')) return slug;
    return null;
  }

  function buildScene(sc, state) {
    const root = new PIXI.Container();
    const bgName = pickBackground(sc, state);
    root.addChild(buildBackground(bgName));

    const charKey = CHAR_FILES[(sc.characters && sc.characters[0]) || 'host'] || 'char_person';
    const charTex = tex[charKey];
    const wrap = new PIXI.Container();
    if (charTex) {
      const shadow = new PIXI.Sprite(radial());
      shadow.anchor.set(0.5); shadow.tint = 0x000000;
      shadow.width = W * 0.4; shadow.height = W * 0.13; shadow.alpha = 0.55; shadow.y = H * 0.745;
      wrap.addChild(shadow);
      const ch = new PIXI.Sprite(charTex);
      ch.anchor.set(0.5, 1);
      const targetH = H * 0.46;
      ch.height = targetH; ch.width = targetH * (ch.texture.width / ch.texture.height);
      ch.x = W / 2; ch.y = H * 0.745;
      wrap.addChild(ch);
      wrap._char = ch;
      wrap._shadow = shadow;
    }
    root.addChild(wrap);

    const slug = keywordObject(sc.line || sc.text);
    let obj = null;
    if (slug && tex[slug]) {
      const s = new PIXI.Sprite(tex[slug]);
      s.anchor.set(0.5);
      s.width = W * 0.22; s.height = s.width * (s.texture.height / s.texture.width);
      s.x = W * 0.76; s.y = H * 0.34;
      root.addChild(s);
      obj = s;
    }
    const dust = new PIXI.Container();
    const bits = [];
    for (let i = 0; i < 16; i++) {
      const d = new PIXI.Sprite(radial());
      d.anchor.set(0.5); d.tint = 0xfff2cf; d.blendMode = 'add';
      const size = 14 + Math.random() * 70;
      d.width = size; d.height = size;
      d.x = Math.random() * W; d.y = Math.random() * H;
      d.alpha = 0.06 + Math.random() * 0.18;
      dust.addChild(d);
      bits.push({ s: d, vy: -6 - Math.random() * 18, vx: (Math.random() - 0.5) * 8, ph: Math.random() * 6.28 });
    }
    root.addChild(dust);
    return { root, wrap, obj, dust: bits, bgName };
  }

  function pickBackground(sc, state) {
    if (sc.background && BACKGROUNDS[sc.background]) return sc.background;
    const idx = (state && state.sceneIndex) || 0;
    const key = BG_ORDER[idx % BG_ORDER.length];
    if (key === 'minimal') return 'office';
    return key;
  }

  function karaoke(sc, preset, progress) {
    const wrap = new PIXI.Container();
    const text = String(sc.line || sc.text || '').trim();
    if (!text) return wrap;
    const fontPx = Math.round(W * 0.044);
    const KEY = /^(\d+|[٠-٩]+|مجاناً|مجانا|سر|خطوة|تحذير|ابدأ|ابدا|الآن|الان)$/;
    const gold = 0xffd166, cyan = 0x7ee8fa;
    const words = text.split(/\s+/).filter(Boolean);
    const nodes = words.map((w) => {
      const t = new PIXI.Text({ text: w, style: { fontFamily: 'Cairo, system-ui, sans-serif', fontSize: fontPx, fontWeight: '700', fill: 0xffffff } });
      t.resolution = 2;
      t._key = KEY.test(w.replace(/[.,!؟?]/g, ''));
      return t;
    });
    const space = fontPx * 0.26;
    const maxW = W * 0.84;
    const lines = [[]];
    let lineW = 0;
    nodes.forEach((n) => {
      const w = n.width + space;
      if (lineW + w > maxW && lines[lines.length - 1].length) { lines.push([]); lineW = 0; }
      lines[lines.length - 1].push(n);
      lineW += w;
    });
    const lineH = fontPx * 1.55;
    const cardH = lines.length * lineH + fontPx * 0.85;
    const widest = Math.max(...lines.map((l) => l.reduce((a, n) => a + n.width + space, 0)));
    const cardW = Math.min(W * 0.92, widest + fontPx * 1.1);
    const cardY = H * 0.86 - cardH / 2;
    const glass = new PIXI.Graphics();
    glass.roundRect((W - cardW) / 2, cardY, cardW, cardH, cardH * 0.32);
    glass.fill({ color: 0x0a0d13, alpha: 0.44 });
    glass.stroke({ width: 2, color: 0xffffff, alpha: 0.18 });
    wrap.addChild(glass);
    const active = Math.min(nodes.length - 1, Math.floor(progress * nodes.length));
    lines.forEach((ln, li) => {
      const total = ln.reduce((a, n) => a + n.width + space, 0) - space;
      let x = (W + total) / 2;
      ln.forEach((n) => {
        const idx = nodes.indexOf(n);
        x -= n.width;
        n.x = x;
        n.y = cardY + cardH / 2 - lineH * (lines.length - 1) / 2 + li * lineH - fontPx * 0.6;
        if (idx === active) {
          n.style.fill = n._key ? gold : ((preset && preset.id === 'tech') ? cyan : 0xffffff);
          n.scale.set(n._key ? 1.14 : 1.08);
        } else {
          n.style.fill = idx < active ? 0xffffff : 0xb9c4d1;
        }
        wrap.addChild(n);
        x -= space;
      });
    });
    return wrap;
  }

  function pickScene(state, t) {
    const scenes = state.scenes || [];
    let acc = 0;
    for (let i = 0; i < scenes.length; i++) {
      const d = Number(scenes[i].duration) || 2;
      if (t < acc + d) return { i, local: (t - acc) / d, sc: scenes[i] };
      acc += d;
    }
    const last = scenes.length - 1;
    return { i: last, local: 1, sc: scenes[last] };
  }

  function cameraFor(name, p, i) {
    const e = p * p * (3 - 2 * p);
    const pick = name || ['zoomIn', 'panRight', 'zoomOut', 'panLeft'][i % 4];
    switch (pick) {
      case 'zoomIn': return { s: 1.02 + e * 0.11, x: 0, y: 0 };
      case 'zoomOut': return { s: 1.13 - e * 0.11, x: 0, y: 0 };
      case 'panLeft': return { s: 1.09, x: (0.5 - e) * 0.07, y: 0 };
      case 'panRight': return { s: 1.09, x: (e - 0.5) * 0.07, y: 0 };
      default: return { s: 1.04, x: 0, y: 0 };
    }
  }

  function draw(t, state) {
    if (!ready || !app) return false;
    resize(app.renderer.width, app.renderer.height);
    const pick = pickScene(state, t);
    if (!pick.sc) return false;
    const key = pick.i + '|' + (pick.sc.background || '') + '|' + (pick.sc.characters || []).join('+') + '|' + (state.type || '');
    if (key !== curKey) {
      if (cur) {
        prev = cur;
        prev.fading = 0.0001;
      }
      cur = buildScene({ ...pick.sc, type: state.type }, { ...state, sceneIndex: pick.i });
      app.stage.addChild(cur.root);
      curKey = key;
    }
    // cross-dissolve of the outgoing scene
    if (prev && prev.root) {
      prev.fading += 0.028;
      prev.root.alpha = Math.max(0, 1 - prev.fading);
      if (prev.root.alpha <= 0) {
        app.stage.removeChild(prev.root);
        prev.root.destroy({ children: true });
        prev = null;
      }
    }
    const cam = cameraFor(pick.sc.camera, pick.local, pick.i);
    const shake = pick.local < 0.18 ? Math.sin(t * 60) * (0.18 - pick.local) * W * 0.004 : 0;
    cur.root.scale.set(cam.s);
    cur.root.x = W / 2 - (W / 2) * cam.s + cam.x * W + shake;
    cur.root.y = H / 2 - (H / 2) * cam.s + cam.y * H;

    const level = (state.lipsync !== false && window.AudioEngine && window.AudioEngine.level) ? window.AudioEngine.level() : 0;
    const ch = cur.wrap && cur.wrap._char;
    if (ch) {
      ch.y = H * 0.745 + Math.sin(t * 2.1) * H * 0.005 - level * H * 0.014;
      ch.scale.x = ch.scale.y * (1 + level * 0.04 + Math.sin(t * 2.1) * 0.005);
      if (cur.wrap._shadow) cur.wrap._shadow.alpha = 0.55 - level * 0.08;
    }
    if (cur.obj) {
      const jump = Math.abs(Math.sin((pick.local * 3) % 1 * Math.PI)) * H * 0.02;
      cur.obj.y = H * 0.34 - jump;
      cur.obj.rotation = Math.sin(t * 1.4) * 0.05;
    }
    cur.dust.forEach((p) => {
      p.s.x += p.vx * 0.016; p.s.y += p.vy * 0.016;
      if (p.s.y < -60) { p.s.y = H + 40; p.s.x = Math.random() * W; }
      p.s.alpha = 0.05 + Math.abs(Math.sin(t * 0.7 + p.ph)) * 0.18;
    });
    if (cur.caption) { app.stage.removeChild(cur.caption); cur.caption.destroy({ children: true }); cur.caption = null; }
    if (state.captions !== false) {
      cur.caption = karaoke(pick.sc, state.preset, pick.local);
      app.stage.addChild(cur.caption);
    }
    app.renderer.render(app.stage);
    return true;
  }

  window.Studio2 = {
    init, draw, resize,
    get canvas() { return app ? app.canvas : null; },
    get ready() { return ready; },
    objects: OBJECTS, backgrounds: Object.keys(BACKGROUNDS)
  };
})();

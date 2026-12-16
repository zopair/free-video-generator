/* cinema-compositor.js — multi-layer cinematic compositor on PixiJS 8 (MIT).
   Layers: gradient background + light glows + vignette + AI grid, depth particles,
   character (AvatarRig), Fluent Emoji 3D objects, frosted-glass Arabic caption with
   word-by-word karaoke, six scene transitions and camera moves.
   Plan comes from director.js; artwork from microsoft/fluentui-emoji (MIT, WebP).
   Renders into its own canvas; app.js blits it into the visible stage. */
(function () {
  'use strict';

  var ASSET_BASE = window.CINEMA_ASSET_BASE || 'assets/emoji3d_w/';
  var ASSET_FALLBACK = window.CINEMA_ASSET_FALLBACK || 'assets/emoji3d/';
  var TRANS_DUR = 0.42;

  var app = null, ready = false, W = 1080, H = 1920;
  var tex = {};
  var planCache = null, planKey = '';

  var rootOuter = null;   // camera + shot container, swapped on shot change
  var curShot = null;
  var prevOuter = null;
  var trans = null;
  var captionLayer = null;
  var flash = null;
  var caption = null;     // {pill, words:[{obj,t0,t1,glow,base}], key}
  var dustLayers = [];
  var fontsReady = false;

  function now() { return performance.now() / 1000; }

  function easeOut(p) { return 1 - Math.pow(1 - p, 3); }
  function easeInOut(p) { return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; }

  /* ---------------- textures ---------------- */

  function imageFrom(url) {
    return new Promise(function (res, rej) {
      var img = new Image();
      img.onload = function () { res(img); };
      img.onerror = function () { rej(new Error('img-fail')); };
      img.src = url;
    });
  }

  async function load(slug) {
    if (tex[slug] !== undefined) return tex[slug];
    // embedded artwork first: no network, no MIME guesswork, ready before frame one
    var inline = window.CINEMA_INLINE && window.CINEMA_INLINE[slug];
    if (inline) {
      try {
        var img = await imageFrom(inline);
        // draw into a canvas first: a canvas source is valid the moment it is created,
        // an <img> source can stay invalid until the GPU upload happens
        var cv = document.createElement('canvas');
        cv.width = img.width; cv.height = img.height;
        cv.getContext('2d').drawImage(img, 0, 0);
        var t = PIXI.Texture.from(cv);
        if (t.source && typeof t.source.update === 'function') { try { t.source.update(); } catch (e3) { } }
        tex[slug] = t;
        return tex[slug];
      } catch (e0) { window.__inlineErr = String(e0 && (e0.message || e0)); }
    }
    try {
      tex[slug] = await PIXI.Assets.load(ASSET_BASE + slug + '.webp');
    } catch (e) {
      try { tex[slug] = await PIXI.Assets.load(ASSET_FALLBACK + slug + '.png'); }
      catch (e2) { tex[slug] = null; }
    }
    return tex[slug];
  }

  function canvasTex(w, h, paint) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    paint(c.getContext('2d'), w, h);
    return PIXI.Texture.from(c);
  }

  function radialTex(inner, outer) {
    return canvasTex(128, 128, function (g, w, h) {
      var gr = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
      gr.addColorStop(0, inner);
      gr.addColorStop(1, outer);
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
    });
  }

  var glowTexA = null, glowTexB = null, vignetteTex = null, dotTex = null;
  var bgCache = {};

  function hexOf(n) { return '#' + ('000000' + n.toString(16)).slice(-6); }

  function bgTexture(kind, w, h) {
    var key = kind.grad.join(',') + '|' + w + 'x' + h;
    if (bgCache[key]) return bgCache[key];
    var t = canvasTex(w, h, function (g) {
      var lg = g.createLinearGradient(0, 0, w * 0.35, h);
      lg.addColorStop(0, kind.grad[0]);
      lg.addColorStop(0.55, kind.grad[1]);
      lg.addColorStop(1, kind.grad[2]);
      g.fillStyle = lg;
      g.fillRect(0, 0, w, h);

      // two depth-blurred light pools
      var pools = [
        { x: w * 0.24, y: h * 0.22, r: w * 0.62, c: kind.glow[0], a: 0.30 },
        { x: w * 0.80, y: h * 0.68, r: w * 0.55, c: kind.glow[1], a: 0.24 }
      ];
      pools.forEach(function (p) {
        var rg = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
        rg.addColorStop(0, 'rgba(' + ((p.c >> 16) & 255) + ',' + ((p.c >> 8) & 255) + ',' + (p.c & 255) + ',' + p.a + ')');
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = rg;
        g.fillRect(0, 0, w, h);
      });

      if (kind.grid) {
        g.strokeStyle = 'rgba(126,232,250,0.10)';
        g.lineWidth = Math.max(1, w * 0.0012);
        var step = w / 14;
        for (var x = step; x < w; x += step) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
        for (var y = step; y < h; y += step) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
      }

      // floor gradient for grounding
      var fg = g.createLinearGradient(0, h * 0.60, 0, h);
      fg.addColorStop(0, 'rgba(0,0,0,0)');
      fg.addColorStop(1, 'rgba(0,0,0,0.45)');
      g.fillStyle = fg;
      g.fillRect(0, h * 0.60, w, h * 0.40);
    });
    bgCache[key] = t;
    return t;
  }

  /* ---------------- init ---------------- */

  async function init(_stage, w, h) {
    if (app) return ready;
    if (!window.PIXI) { window.__cinemaErr = 'no-pixi'; return false; }
    try {
      var cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      app = new PIXI.Application();
      await app.init({
        canvas: cv, width: w, height: h, backgroundAlpha: 0,
        antialias: true, resolution: 1, autoDensity: false,
        preference: 'webgl', preserveDrawingBuffer: true
      });
      W = w; H = h;

      glowTexA = radialTex('rgba(255,255,255,0.55)', 'rgba(255,255,255,0)');
      glowTexB = radialTex('rgba(255,255,255,0.30)', 'rgba(255,255,255,0)');
      vignetteTex = canvasTex(256, 256, function (g, vw, vh) {
        var rg = g.createRadialGradient(vw / 2, vh / 2, vw * 0.28, vw / 2, vh / 2, vw * 0.78);
        rg.addColorStop(0, 'rgba(0,0,0,0)');
        rg.addColorStop(1, 'rgba(0,0,0,0.62)');
        g.fillStyle = rg;
        g.fillRect(0, 0, vw, vh);
      });
      dotTex = radialTex('rgba(255,255,255,0.95)', 'rgba(255,255,255,0)');

      captionLayer = new PIXI.Container();
      app.stage.addChild(captionLayer);

      flash = new PIXI.Graphics();
      flash.rect(0, 0, W, H).fill({ color: 0xffffff, alpha: 1 });
      flash.alpha = 0;
      flash.visible = false;
      app.stage.addChild(flash);

      if (document.fonts && document.fonts.ready) {
        document.fonts.load('700 48px Cairo').catch(function () {});
        document.fonts.ready.then(function () { fontsReady = true; caption = null; });
      }

      // preload every piece of artwork the plan can reference
      var slugs = ['char_man', 'char_woman', 'char_person', 'char_child', 'char_older_person',
        'handshake', 'megaphone', 'sparkles', 'speech_balloon'];
      if (window.Director && window.Director.OBJECTS) slugs = slugs.concat(window.Director.OBJECTS);
      await Promise.all(slugs.map(function (sl) { return load(sl); }));
      ready = !!(tex.char_man || tex.char_person);
    } catch (e) {
      window.__cinemaErr = (e && (e.stack || e.message)) || String(e);
      try { if (app) { app.destroy(true, { children: true }); } } catch (e2) { /* ignore */ }
      app = null;
      ready = false;
    }
    return ready;
  }

  function resize(w, h) {
    if (!app || (w === W && h === H)) return;
    W = w; H = h;
    app.renderer.resize(w, h);
    bgCache = {};
    planKey = '';
    curShot = null;
    if (flash) {
      flash.clear();
      flash.rect(0, 0, W, H).fill({ color: 0xffffff, alpha: 1 });
      flash.alpha = 0;
    }
  }

  /* ---------------- scene build ---------------- */

  function dustLayer(count, size, alpha, depth) {
    var c = new PIXI.Container();
    var items = [];
    for (var i = 0; i < count; i++) {
      var s = new PIXI.Sprite(dotTex);
      s.anchor.set(0.5);
      s.width = s.height = size * (0.5 + Math.random());
      s.x = Math.random() * W;
      s.y = Math.random() * H;
      s.alpha = alpha * (0.4 + Math.random() * 0.6);
      s.blendMode = 'add';
      c.addChild(s);
      items.push({ s: s, vy: -(6 + Math.random() * 18) * depth, vx: (Math.random() - 0.5) * 6 * depth, ph: Math.random() * 6.28 });
    }
    c._items = items;
    c._depth = depth;
    return c;
  }

  function buildCharacter(shot) {
    if (window.AvatarRig && window.AvatarRig.build) {
      try {
        var node = window.AvatarRig.build(shot, W, H, tex);
        if (node && node.body) { node._avatar = true; return node; }
      } catch (e) { window.__avatarErr = String(e); }
    }
    var base = tex[shot.char] || tex.char_man;
    if (!base) { window.__cinemaErr = 'char-texture-missing:' + shot.char; return null; }
    var sp = new PIXI.Sprite(base);
    sp.anchor.set(0.5, 1);
    var targetH = H * 0.44;
    var ratio = sp.texture.width / sp.texture.height || 1;
    sp.height = targetH;
    sp.width = targetH * ratio;
    if (sp.width > W * 0.72) { sp.width = W * 0.72; sp.height = sp.width / ratio; }
    sp.x = W * 0.5;
    sp.y = H * 0.82;
    var box = new PIXI.Container();
    box.addChild(sp);
    box._body = sp;
    box._shadow = null;
    return box;
  }

  /* ---------------- realistic mode ---------------- */

  function coverFit(sp) {
    var tw = sp.texture.width || 0, th = sp.texture.height || 0;
    if (tw < 2 || th < 2) { sp._fit = 1; sp.anchor.set(0.5); sp.x = W / 2; sp.y = H / 2; return; }
    var k = Math.max(W / tw, H / th);
    sp.anchor.set(0.5);
    sp.scale.set(k);
    sp._fit = k;
    sp.x = W / 2; sp.y = H / 2;
  }

  function buildCard(kind, index) {
    var c = new PIXI.Container();
    var w = W * 0.52, h = H * 0.075;
    var g = new PIXI.Graphics();
    g.roundRect(-w / 2, -h / 2, w, h, h * 0.28)
      .fill({ color: 0x0a0e16, alpha: 0.82 })
      .stroke({ width: Math.max(2, W * 0.002), color: kind.tone, alpha: 0.75 });
    c.addChild(g);
    var dot = new PIXI.Graphics();
    dot.circle(-w / 2 + h * 0.5, 0, h * 0.20).fill({ color: kind.tone, alpha: 1 });
    c.addChild(dot);
    var t1 = new PIXI.Text({
      text: kind.title,
      style: { fontFamily: 'Cairo', fontSize: Math.round(W * 0.030), fontWeight: '700', fill: 0xffffff }
    });
    t1.anchor.set(1, 0.5);
    t1.x = w / 2 - h * 0.28;
    t1.y = -h * 0.16;
    c.addChild(t1);
    var t2 = new PIXI.Text({
      text: kind.body,
      style: { fontFamily: 'Cairo', fontSize: Math.round(W * 0.026), fontWeight: '600', fill: kind.tone }
    });
    t2.anchor.set(1, 0.5);
    t2.x = w / 2 - h * 0.28;
    t2.y = h * 0.20;
    c.addChild(t2);
    c.x = W * 0.5;
    c.y = H * (0.24 + index * 0.11);
    c.scale.set(0.01);
    c.alpha = 0;
    return c;
  }

  function buildRealShot(shot, state) {
    var outer = new PIXI.Container();
    var cam = new PIXI.Container();
    outer.addChild(cam);

    var texReal = window.RealCinema ? window.RealCinema.textureFor(shot.i, PIXI) : null;
    if (texReal) {
      var photo = new PIXI.Sprite(texReal);
      coverFit(photo);
      cam.addChild(photo);
      outer._photo = photo;
    } else {
      // no photo for this scene yet: show the gradient so the frame is never blank
      var bg = new PIXI.Sprite(bgTexture(shot.bgKind, W, H));
      bg.width = W; bg.height = H;
      cam.addChild(bg);
      outer._photo = null;
    }

    // warm grade + soft light pass
    var warm = new PIXI.Graphics();
    warm.rect(0, 0, W, H).fill({ color: 0xff9a4d, alpha: 0.10 });
    warm.blendMode = 'overlay';
    cam.addChild(warm);
    outer._warm = warm;

    var light = new PIXI.Sprite(glowTexA);
    light.width = W * 1.1; light.height = H * 0.7;
    light.x = W * 0.2; light.y = H * 0.05;
    light.alpha = 0.10;
    light.blendMode = 'add';
    cam.addChild(light);

    var vig = new PIXI.Sprite(vignetteTex);
    vig.width = W; vig.height = H;
    cam.addChild(vig);

    var cards = [];
    var kinds = window.RealCinema ? window.RealCinema.cardsFor(shot.text) : [];
    for (var i = 0; i < kinds.length; i++) {
      var card = buildCard(kinds[i], i);
      cam.addChild(card);
      cards.push({ node: card, at: 0.22 + i * 0.18 });
    }

    outer._cam = cam;
    outer._char = null;
    outer._objects = [];
    outer._cards = cards;
    outer._shot = shot;
    outer._real = true;
    return outer;
  }

  function buildShot(shot) {
    var outer = new PIXI.Container();
    var cam = new PIXI.Container();
    outer.addChild(cam);

    var bg = new PIXI.Sprite(bgTexture(shot.bgKind, W, H));
    bg.width = W; bg.height = H;
    cam.addChild(bg);

    var d1 = dustLayer(26, W * 0.012, 0.22, 0.4);
    var d2 = dustLayer(16, W * 0.022, 0.16, 0.8);
    var d3 = dustLayer(8, W * 0.040, 0.10, 1.4);
    cam.addChild(d1); cam.addChild(d2); cam.addChild(d3);
    dustLayers = [d1, d2, d3];

    var charNode = buildCharacter(shot);
    if (charNode) {
      if (charNode._avatar) {
        // plain sprites straight into the camera layer; no wrapper container
        cam.addChild(charNode.body);
        if (charNode.accent) cam.addChild(charNode.accent);
      } else {
        cam.addChild(charNode);
      }
    }

    var objects = [];
    for (var i = 0; i < shot.objects.length; i++) {
      var o = shot.objects[i];
      var t = tex[o.slug];
      if (!t) continue;
      var sp = new PIXI.Sprite(t);
      sp.anchor.set(0.5);
      sp.width = sp.height = W * o.size;
      sp.x = (i === 0 ? W * 0.76 : W * 0.24);
      sp.y = (i === 0 ? H * 0.34 : H * 0.44);
      sp.alpha = 0;
      sp.scale.set(0.01);
      sp.blendMode = 'normal';
      cam.addChild(sp);
      objects.push({ sprite: sp, at: o.at, base: W * o.size, fired: false });
    }

    var vig = new PIXI.Sprite(vignetteTex);
    vig.width = W; vig.height = H;
    cam.addChild(vig);

    outer._cam = cam;
    outer._char = charNode;
    outer._objects = objects;
    outer._shot = shot;
    return outer;
  }

  /* ---------------- caption ---------------- */

  function layoutWords(words, fs, maxW) {
    var space = fs * 0.34;
    var lines = [], line = [], lineW = 0;
    for (var i = 0; i < words.length; i++) {
      var probe = new PIXI.Text({
        text: words[i].w,
        style: { fontFamily: 'Cairo', fontSize: fs, fontWeight: '700', fill: 0xffffff }
      });
      var wpx = probe.width;
      probe.destroy();
      if (wpx > maxW) return null;
      if (lineW > 0 && lineW + space + wpx > maxW) {
        lines.push({ items: line, width: lineW });
        line = []; lineW = 0;
      }
      line.push({ word: words[i], w: wpx });
      lineW += (lineW > 0 ? space : 0) + wpx;
    }
    if (line.length) lines.push({ items: line, width: lineW });
    return { lines: lines, space: space };
  }

  function buildCaption(shot, preset) {
    var maxW = W * 0.80;
    var fs = Math.round(W * 0.050);
    var layout = null;
    for (; fs >= Math.round(W * 0.024); fs -= 2) {
      layout = layoutWords(shot.words, fs, maxW);
      if (layout && layout.lines.length <= 3) break;
      layout = null;
    }
    if (!layout) layout = layoutWords(shot.words, Math.round(W * 0.024), W * 0.90) || { lines: [], space: 8 };

    var lineH = fs * 1.34;
    var totalH = layout.lines.length * lineH;
    var boxW = 0;
    layout.lines.forEach(function (l) { boxW = Math.max(boxW, l.width); });
    var padX = fs * 0.72, padY = fs * 0.46;

    var group = new PIXI.Container();
    var pill = new PIXI.Graphics();
    var pw = Math.min(W * 0.92, boxW + padX * 2);
    var ph = totalH + padY * 2;
    pill.roundRect(-pw / 2, -ph / 2, pw, ph, Math.min(ph / 2, fs * 0.9))
      .fill({ color: 0x0a0e16, alpha: 0.52 })
      .stroke({ width: Math.max(2, W * 0.0022), color: 0xffffff, alpha: 0.22 });
    group.addChild(pill);

    var words = [];
    var y = -totalH / 2 + lineH / 2;
    layout.lines.forEach(function (l) {
      var x = l.width / 2;  // RTL: start at the right edge of the line
      l.items.forEach(function (it) {
        var txt = new PIXI.Text({
          text: it.word.w,
          style: {
            fontFamily: 'Cairo', fontSize: fs, fontWeight: '700',
            fill: 0xffffff, align: 'center'
          }
        });
        txt.anchor.set(0.5);
        txt.x = x - it.w / 2;
        txt.y = y;
        group.addChild(txt);
        words.push({ obj: txt, t0: it.word.t0, t1: it.word.t1, glow: it.word.glow, baseW: it.w });
        x -= it.w + layout.space;
      });
      y += lineH;
    });

    group.x = W / 2;
    group.y = H * 0.865;
    group._words = words;
    return group;
  }

  function updateCaption(t, shot, state) {
    if (state.captions === false) {
      if (caption) { captionLayer.removeChild(caption); caption.destroy({ children: true }); caption = null; }
      return;
    }
    var key = shot.i + '|' + W + 'x' + H + '|' + shot.text;
    if (!caption || caption._key !== key) {
      if (caption) { captionLayer.removeChild(caption); caption.destroy({ children: true }); }
      caption = buildCaption(shot, state.preset);
      caption._key = key;
      captionLayer.addChild(caption);
    }
    var words = caption._words || [];
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      var active = t >= w.t0 && t < w.t1;
      var passed = t >= w.t1;
      var st = w.obj.style;
      if (active) {
        st.fill = w.glow ? 0x7ee8fa : 0xffd166;
        w.obj.scale.set(1.10);
        st.dropShadow = { color: w.glow ? 0x7ee8fa : 0xffd166, alpha: 0.55, blur: 6, distance: 0 };
      } else if (passed) {
        st.fill = w.glow ? 0x7ee8fa : 0xffffff;
        w.obj.scale.set(1.0);
        st.dropShadow = false;
      } else {
        st.fill = 0xffffff;
        w.obj.alpha = 0.62;
        w.obj.scale.set(1.0);
        st.dropShadow = false;
      }
      if (active || passed) w.obj.alpha = 1;
    }
  }

  /* ---------------- camera ---------------- */

  function cameraFor(name, p) {
    var e = easeInOut(p);
    switch (name) {
      case 'zoomIn': return { s: 1.02 + e * 0.10, x: 0, y: 0 };
      case 'zoomOut': return { s: 1.12 - e * 0.10, x: 0, y: 0 };
      case 'panLeft': return { s: 1.08, x: (0.5 - e) * 0.06, y: 0 };
      case 'panRight': return { s: 1.08, x: (e - 0.5) * 0.06, y: 0 };
      case 'push': return { s: 1.04 + e * 0.16, x: 0, y: -e * 0.02 };
      case 'orbit': return { s: 1.06 + e * 0.06, x: Math.sin(e * Math.PI * 0.9) * 0.03, y: Math.cos(e * Math.PI * 0.9) * 0.012 - 0.012 };
      default: return { s: 1.04, x: 0, y: 0 };
    }
  }

  function applyCamera(cam, c) {
    cam.scale.set(c.s);
    cam.x = W / 2 - (W / 2) * c.s + c.x * W;
    cam.y = H / 2 - (H / 2) * c.s + c.y * H;
  }

  /* ---------------- transitions ---------------- */

  function startTransition(type, outgoing) {
    trans = { type: type, p: 0, prev: outgoing };
    if (window.AudioEngine && window.AudioEngine.sfx) { try { window.AudioEngine.sfx('whoosh'); } catch (e) { /* ignore */ } }
    if (outgoing) { outgoing._cam.alpha = 1; }
    if (type === 'fade-white' || type === 'flash-zoom') { flash.visible = true; }
  }

  function updateTransition(dt) {
    if (!trans) return;
    trans.p = Math.min(1, trans.p + dt / TRANS_DUR);
    var p = trans.p;
    var prev = trans.prev;
    var cam = rootOuter ? rootOuter._cam : null;
    var blur = 0;

    if (trans.type === 'cross-dissolve') {
      if (rootOuter) rootOuter.alpha = easeOut(p);
      if (prev) prev.alpha = 1 - p;
    } else if (trans.type === 'flash-zoom') {
      if (cam) { var s = 1.20 - 0.20 * easeOut(p); cam.scale.set(s); }
      flash.alpha = Math.sin(Math.min(1, p) * Math.PI) * 0.75;
      if (p >= 1) { flash.alpha = 0; flash.visible = false; }
    } else if (trans.type === 'slide-blur') {
      if (cam) { cam.x = (1 - easeOut(p)) * W * 0.55; }
      blur = 14 * (1 - p);
      if (prev && prev._cam) prev._cam.x = -easeOut(p) * W * 0.35;
    } else if (trans.type === 'whip-pan') {
      if (cam) { cam.x = (1 - easeOut(p)) * W * 0.95; }
      blur = 22 * (1 - p);
    } else if (trans.type === 'zoom-punch') {
      if (cam) { var s2 = 1.34 - 0.34 * easeOut(p); cam.scale.set(s2); cam.rotation = (1 - p) * 0.02; }
    } else if (trans.type === 'fade-white') {
      flash.alpha = (1 - p) * 0.9;
      if (rootOuter) rootOuter.alpha = Math.min(1, p * 2);
      if (p >= 1) { flash.alpha = 0; flash.visible = false; }
    }

    if (blur > 0.4 && rootOuter) {
      if (!rootOuter.filters) rootOuter.filters = [new PIXI.BlurFilter(blur)];
      else rootOuter.filters[0].strength = blur;
    } else if (rootOuter && rootOuter.filters) {
      rootOuter.filters = null;
    }

    if (p >= 1) {
      if (prev) {
        if (prev.parent) prev.parent.removeChild(prev);
        prev.destroy({ children: true });
      }
      if (rootOuter && rootOuter.filters) rootOuter.filters = null;
      if (rootOuter) { rootOuter.alpha = 1; rootOuter.rotation = 0; }
      trans = null;
    }
  }

  /* ---------------- frame ---------------- */

  var lastT = 0;

  function draw(t, state) {
    if (!ready || !app || !window.Director) return false;
    var dt = Math.max(0.001, Math.min(0.1, t - lastT));
    lastT = t;

    var k = window.Director.key(state);
    if (k !== planKey || !planCache) {
      planCache = window.Director.plan(state);
      planKey = k;
      caption = null;
    }
    var hit = window.Director.shotAt(planCache, t);
    if (!hit) return false;
    var shot = hit.shot;

    if (!curShot || curShot.i !== shot.i || !rootOuter || (!!rootOuter._real !== (state.mode === 'real'))) {
      var next = state.mode === 'real' ? buildRealShot(shot, state) : buildShot(shot);
      app.stage.addChildAt(next, 0);
      var outgoing = rootOuter;
      rootOuter = next;
      curShot = shot;
      if (outgoing) startTransition(shot.transition, outgoing);
    }

    var camC = cameraFor(shot.camera, hit.local);
    var shake = 0;
    for (var b = 0; b < shot.beats.length; b++) {
      var dtb = t - shot.beats[b];
      if (dtb >= 0 && dtb < 0.32) shake += Math.sin(dtb * 58) * (1 - dtb / 0.32) * W * 0.006;
    }
    if (hit.local < 0.10) shake += Math.sin(t * 52) * (0.10 - hit.local) * W * 0.010;
    applyCamera(rootOuter._cam, { s: camC.s, x: camC.x, y: camC.y });
    rootOuter._cam.x += shake;

    // realistic mode: Ken Burns push / pan and floating cards
    if (rootOuter._real) {
      var p = hit.local;
      var e = easeInOut(p);
      var ph = rootOuter._photo;
      if (ph) {
        var move = shot.camera;
        var z = 1.04 + e * 0.10;
        var dx = 0, dy = 0;
        if (move === 'panLeft') { dx = (0.5 - e) * W * 0.05; z = 1.12; }
        else if (move === 'panRight') { dx = (e - 0.5) * W * 0.05; z = 1.12; }
        else if (move === 'zoomOut') { z = 1.16 - e * 0.10; }
        else if (move === 'orbit') { dx = Math.sin(e * Math.PI) * W * 0.02; dy = Math.cos(e * Math.PI) * H * 0.01; }
        ph.scale.set((ph._fit || 1) * z);
        ph.x = W / 2 + dx;
        ph.y = H / 2 + dy;
      }
      var cards = rootOuter._cards || [];
      for (var ci = 0; ci < cards.length; ci++) {
        var cd = cards[ci];
        var lp = hit.local - cd.at;
        if (lp < 0) { cd.node.alpha = 0; cd.node.scale.set(0.01); continue; }
        var k = Math.min(1, lp / 0.32);
        var back = 1 + 0.16 * Math.sin(k * Math.PI);
        cd.node.scale.set(k * back);
        cd.node.alpha = Math.min(1, k * 1.6);
        cd.node.y = H * (0.24 + ci * 0.11) + Math.sin(t * 1.4 + ci) * H * 0.004;
      }
      updateTransition(dt);
      updateCaption(t - shot.start, shot, state);
      app.renderer.render(app.stage);
      return true;
    }

    // character animation
    var level = 0;
    if (state.lipsync !== false && window.AudioEngine && window.AudioEngine.level) {
      try { level = window.AudioEngine.level() || 0; } catch (e) { level = 0; }
    }
    var ch = rootOuter._char;
    if (ch) {
      if (window.AvatarRig && window.AvatarRig.update && ch._avatar) {
        window.AvatarRig.update(ch, t, level, dt);
      } else if (ch._body) {
        var body = ch._body;
        body.y = H * 0.82 + Math.sin(t * 2.1) * H * 0.004 - level * H * 0.010;
        body.scale.y = body.scale.x * (1 + level * 0.035);
      }
    }

    // objects pop-in with a gentle jump
    var objs = rootOuter._objects || [];
    for (var i = 0; i < objs.length; i++) {
      var o = objs[i];
      var local = hit.local - o.at;
      if (local < 0) { o.sprite.alpha = 0; continue; }
      if (!o.fired) {
        o.fired = true;
        if (window.AudioEngine && window.AudioEngine.sfx) { try { window.AudioEngine.sfx('pop'); } catch (e) { /* ignore */ } }
      }
      var pop = Math.min(1, local / 0.35);
      var back = pop < 1 ? 1 + 0.18 * Math.sin(pop * Math.PI) : 1;
      var jump = Math.abs(Math.sin((local * 1.6) % 1 * Math.PI)) * H * 0.012;
      o.sprite.alpha = Math.min(1, pop * 1.4);
      o.sprite.scale.set((o.base / o.sprite.texture.width) * pop * back);
      o.sprite.y = (i === 0 ? H * 0.34 : H * 0.44) - jump;
      o.sprite.rotation = Math.sin(t * 1.3 + i) * 0.05;
    }

    // depth particles
    for (var d = 0; d < dustLayers.length; d++) {
      var layer = dustLayers[d];
      var items = layer._items || [];
      for (var j = 0; j < items.length; j++) {
        var p = items[j];
        p.s.y += p.vy * dt * 10;
        p.s.x += p.vx * dt * 10 + Math.sin(t * 0.6 + p.ph) * 0.25;
        if (p.s.y < -40) { p.s.y = H + 30; p.s.x = Math.random() * W; }
        if (p.s.x < -40) p.s.x = W + 30;
        if (p.s.x > W + 40) p.s.x = -30;
        p.s.alpha = (0.05 + Math.abs(Math.sin(t * 0.7 + p.ph)) * 0.22) * (layer._depth || 1);
      }
    }

    updateTransition(dt);
    updateCaption(t - shot.start, shot, state);

    app.renderer.render(app.stage);
    return true;
  }

  window.Cinema = {
    init: init,
    draw: draw,
    resize: resize,
    get canvas() { return app ? app.canvas : null; },
    get ready() { return ready; },
    get plan() { return planCache; },
    get app() { return app; },
    get stage() { return app ? app.stage : null; },
    assets: ASSET_BASE,
    debug: function () {
      return {
        ready: ready, w: W, h: H, planKey: planKey,
        shots: planCache ? planCache.shots.length : 0,
        captionWords: caption && caption._words ? caption._words.length : 0,
        textures: Object.keys(tex).filter(function (k) { return !!tex[k]; }).length,
        err: window.__cinemaErr || null, avatarErr: window.__avatarErr || null
      };
    }
  };
  // keep the old name working for app.js
  window.Studio2 = window.Cinema;
})();

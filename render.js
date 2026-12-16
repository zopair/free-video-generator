/* Canvas renderer: animated backgrounds + kinetic typography (Arabic RTL + English LTR)
   Pure Canvas 2D, no dependencies, deterministic in time so preview and export match. */
(function () {
  const RATIOS = {
    '9:16': [1080, 1920],
    '16:9': [1920, 1080],
    '1:1': [1080, 1080]
  };

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const ease = {
    outCubic: (t) => 1 - Math.pow(1 - t, 3),
    outQuint: (t) => 1 - Math.pow(1 - t, 5),
    outExpo: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
    outBack: (t) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
    inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
  };

  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

  function isArabic(text) { return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text); }

  /* ---------------- layout ---------------- */
  function tokenize(text) {
    const out = [];
    const raw = String(text || '').replace(/\s+/g, ' ').trim();
    if (!raw) return out;
    raw.split(' ').forEach((word) => {
      let w = word;
      let emph = false;
      let punct = '';
      const pm = w.match(/[.,!\u061F?\u061B:\u00BB\u00AB"'\)\]]+$/);
      if (pm) { punct = pm[0]; w = w.slice(0, -punct.length); }
      if (w.length > 2 && w.charAt(0) === '*' && w.charAt(w.length - 1) === '*') {
        emph = true;
        w = w.slice(1, -1);
      }
      if (w) out.push({ text: w + punct, emph });
    });
    return out;
  }

  function fontString(size, weight, family) {
    return weight + ' ' + Math.round(size) + 'px ' + family + ', "Noto Sans Arabic", "Segoe UI", Tahoma, sans-serif';
  }

  function layoutScene(ctx, text, W, H, preset, ratio) {
    const arabic = isArabic(text);
    const family = arabic ? preset.font.ar : preset.font.en;
    const weight = preset.font.weight;
    const maxW = W * (ratio === '16:9' ? 0.78 : 0.84);
    const maxH = H * (ratio === '16:9' ? 0.56 : 0.5);
    const words = tokenize(text);
    let size = Math.round(Math.min(W, H) * (ratio === '16:9' ? 0.105 : 0.093));
    const minSize = Math.round(Math.min(W, H) * 0.045);
    let lines = [];
    let lineH = 0;

    function build(sz) {
      const base = fontString(sz, weight, family);
      const emphFont = fontString(sz * 1.02, Math.min(1000, weight + 100), family);
      ctx.font = base;
      const space = ctx.measureText(' ').width * 1.05;
      const result = [];
      let line = [];
      let lineW = 0;
      for (const word of words) {
        ctx.font = word.emph ? emphFont : base;
        const w = ctx.measureText(word.text).width;
        if (lineW + (line.length ? space : 0) + w > maxW && line.length) {
          result.push({ words: line, width: lineW });
          line = [];
          lineW = 0;
        }
        lineW += (line.length ? space : 0) + w;
        line.push(Object.assign({}, word, { width: w }));
      }
      if (line.length) result.push({ words: line, width: lineW });
      return { lines: result, space, base, emphFont };
    }

    let built = build(size);
    while ((built.lines.length * size * 1.34 > maxH || built.lines.some((l) => l.width > maxW)) && size > minSize) {
      size = Math.round(size * 0.94);
      built = build(size);
    }
    lines = built.lines;
    lineH = size * 1.34;

    // longest word protection
    const widest = Math.max.apply(null, words.map((w) => { ctx.font = fontString(size, weight, family); return ctx.measureText(w.text).width; }).concat([0]));
    if (widest > maxW) {
      const scale = maxW / widest;
      size = Math.round(size * scale * 0.98);
      built = build(size);
      lines = built.lines;
      lineH = size * 1.34;
    }

    return {
      arabic, family, weight, size, lineH, lines, space: built.space,
      blockH: lines.length * lineH,
      rtl: arabic
    };
  }

  /* ---------------- backgrounds ---------------- */
  function noisePattern() {
    if (noisePattern.cache) return noisePattern.cache;
    const c = document.createElement('canvas');
    c.width = c.height = 96;
    const nctx = c.getContext('2d');
    const img = nctx.createImageData(96, 96);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 120 + Math.random() * 135;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 26;
    }
    nctx.putImageData(img, 0, 0);
    noisePattern.cache = c;
    return c;
  }

  function baseGradient(ctx, W, H, preset) {
    const g = ctx.createLinearGradient(0, 0, W * 0.35, H);
    g.addColorStop(0, preset.palette.bg1);
    g.addColorStop(0.55, preset.palette.bg0);
    g.addColorStop(1, '#040405');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  function glowBlob(ctx, x, y, r, color, alpha) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.restore();
  }

  function particles(ctx, W, H, t, preset, seed, opts) {
    const rnd = mulberry32(seed);
    const n = opts.count;
    ctx.save();
    for (let i = 0; i < n; i++) {
      const x0 = rnd() * W;
      const y0 = rnd() * H;
      const r = opts.min + rnd() * (opts.max - opts.min);
      const sp = opts.speed * (0.5 + rnd());
      const ph = rnd() * Math.PI * 2;
      const drift = Math.sin(t * 0.6 + ph) * opts.drift;
      let y = (y0 - sp * t) % (H + 80);
      if (y < -80) y += H + 80;
      const alpha = opts.alpha * (0.35 + 0.65 * Math.abs(Math.sin(t * 0.8 + ph)));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = opts.color;
      if (opts.glow) {
        ctx.shadowColor = opts.color;
        ctx.shadowBlur = r * 4;
      }
      ctx.beginPath();
      ctx.arc(x0 + drift, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  const BG = {
    grid(ctx, W, H, t, preset, seed) {
      baseGradient(ctx, W, H, preset);
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, 'rgba(121,180,255,0.10)');
      g.addColorStop(0.6, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      const step = Math.round(W / 9);
      ctx.save();
      ctx.strokeStyle = preset.palette.line;
      ctx.lineWidth = Math.max(1, W / 900);
      const off = (t * 12) % step;
      for (let x = -step; x < W + step; x += step) {
        ctx.beginPath(); ctx.moveTo(x + off, 0); ctx.lineTo(x + off, H); ctx.stroke();
      }
      for (let y = -step; y < H + step; y += step) {
        ctx.beginPath(); ctx.moveTo(0, y + off); ctx.lineTo(W, y + off); ctx.stroke();
      }
      ctx.restore();

      glowBlob(ctx, W * 0.5, H * 0.42, Math.min(W, H) * 0.62, preset.palette.glow, 0.16);
      glowBlob(ctx, W * 0.2, H * 0.8, Math.min(W, H) * 0.4, preset.palette.glow2, 0.10);

      particles(ctx, W, H, t, preset, seed, {
        count: 46, min: W * 0.0018, max: W * 0.0042, speed: H * 0.02,
        drift: W * 0.01, alpha: 0.55, color: preset.palette.glow2, glow: true
      });

      // scan line
      const scanY = ((t * 0.14) % 1) * H;
      const sg = ctx.createLinearGradient(0, scanY - H * 0.05, 0, scanY + H * 0.05);
      sg.addColorStop(0, 'rgba(121,180,255,0)');
      sg.addColorStop(0.5, 'rgba(121,180,255,0.10)');
      sg.addColorStop(1, 'rgba(121,180,255,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(0, scanY - H * 0.05, W, H * 0.1);
    },

    embers(ctx, W, H, t, preset, seed) {
      baseGradient(ctx, W, H, preset);
      glowBlob(ctx, W * 0.5, H * 0.72, Math.min(W, H) * 0.85, preset.palette.glow, 0.20);
      glowBlob(ctx, W * 0.15, H * 0.25, Math.min(W, H) * 0.5, preset.palette.glow2, 0.07);
      particles(ctx, W, H, t, preset, seed + 7, {
        count: 60, min: W * 0.0012, max: W * 0.0038, speed: H * 0.045,
        drift: W * 0.016, alpha: 0.7, color: preset.palette.glow, glow: true
      });
      particles(ctx, W, H, t, preset, seed + 11, {
        count: 24, min: W * 0.0009, max: W * 0.0022, speed: H * 0.075,
        drift: W * 0.028, alpha: 0.45, color: preset.palette.glow2, glow: false
      });
    },

    bands(ctx, W, H, t, preset, seed) {
      baseGradient(ctx, W, H, preset);
      ctx.save();
      ctx.translate(W * 0.5, H * 0.5);
      ctx.rotate(-0.32);
      const bandW = W * 0.16;
      for (let i = -6; i < 10; i++) {
        const x = i * bandW + ((t * W * 0.05) % bandW);
        ctx.fillStyle = i % 3 === 0 ? 'rgba(224,87,79,0.05)' : 'rgba(255,255,255,0.028)';
        ctx.fillRect(x, -H, bandW * 0.55, H * 2);
      }
      ctx.restore();
      glowBlob(ctx, W * 0.5, H * 0.4, Math.min(W, H) * 0.7, preset.palette.glow, 0.12);

      // bottom ticker bar
      const barH = H * 0.055;
      const by = H - barH;
      ctx.fillStyle = 'rgba(5,6,8,0.82)';
      ctx.fillRect(0, by, W, barH);
      ctx.fillStyle = preset.palette.glow2;
      ctx.fillRect(0, by, W, Math.max(2, H * 0.0035));
      const dotR = barH * 0.16;
      ctx.beginPath();
      ctx.fillStyle = preset.palette.glow2;
      ctx.globalAlpha = 0.55 + 0.45 * Math.abs(Math.sin(t * 2.2));
      ctx.arc(W * 0.5, by + barH * 0.5, dotR, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      const lineY = by + barH * 0.5;
      ctx.strokeStyle = 'rgba(255,255,255,0.10)';
      ctx.lineWidth = Math.max(1, H * 0.0015);
      ctx.beginPath();
      ctx.moveTo(W * 0.12, lineY);
      ctx.lineTo(W * 0.42, lineY);
      ctx.moveTo(W * 0.58, lineY);
      ctx.lineTo(W * 0.88, lineY);
      ctx.stroke();
    },

    sheen(ctx, W, H, t, preset, seed) {
      baseGradient(ctx, W, H, preset);
      glowBlob(ctx, W * 0.5, H * 0.45, Math.min(W, H) * 0.7, preset.palette.glow, 0.17);
      ctx.save();
      ctx.translate(W * 0.5, H * 0.5);
      ctx.rotate(-0.5);
      const sweep = ((t * 0.22) % 1.6) - 0.3;
      const x = (sweep - 0.5) * W * 2;
      const g = ctx.createLinearGradient(x - W * 0.28, 0, x + W * 0.28, 0);
      g.addColorStop(0, 'rgba(243,227,191,0)');
      g.addColorStop(0.5, 'rgba(243,227,191,0.13)');
      g.addColorStop(1, 'rgba(243,227,191,0)');
      ctx.fillStyle = g;
      ctx.fillRect(-W, -H, W * 2, H * 2);
      ctx.restore();
      particles(ctx, W, H, t, preset, seed + 3, {
        count: 30, min: W * 0.001, max: W * 0.0026, speed: H * 0.018,
        drift: W * 0.012, alpha: 0.5, color: preset.palette.glow, glow: true
      });
    },

    frame(ctx, W, H, t, preset, seed) {
      baseGradient(ctx, W, H, preset);
      glowBlob(ctx, W * 0.5, H * 0.5, Math.min(W, H) * 0.75, preset.palette.glow, 0.09);
      particles(ctx, W, H, t, preset, seed + 5, {
        count: 34, min: W * 0.0009, max: W * 0.0021, speed: H * 0.012,
        drift: W * 0.02, alpha: 0.4, color: preset.palette.glow, glow: false
      });
      const m = Math.min(W, H) * 0.055;
      const inset = m * 0.35;
      ctx.save();
      ctx.strokeStyle = 'rgba(232,215,176,0.34)';
      ctx.lineWidth = Math.max(1.5, W * 0.0018);
      ctx.strokeRect(m, m, W - m * 2, H - m * 2);
      ctx.strokeStyle = 'rgba(232,215,176,0.14)';
      ctx.lineWidth = Math.max(1, W * 0.0011);
      ctx.strokeRect(m + inset, m + inset, W - (m + inset) * 2, H - (m + inset) * 2);
      // corner ticks
      const tick = m * 0.55;
      ctx.strokeStyle = 'rgba(232,215,176,0.65)';
      ctx.lineWidth = Math.max(2, W * 0.0024);
      const corners = [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]];
      corners.forEach(([cx, cy, dx, dy]) => {
        ctx.beginPath();
        ctx.moveTo(cx + dx * tick, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy + dy * tick);
        ctx.stroke();
      });
      ctx.restore();
    }
  };

  /* ---------------- text ---------------- */
  function drawSceneText(ctx, W, H, preset, layout, p, t, ratio, dur) {
    const sceneDur = Math.max(0.8, dur || 3);
    const inSec = Math.min(0.7, Math.max(0.32, sceneDur * 0.3));
    const inDur = Math.min(0.85, inSec / sceneDur);
    const outSec = Math.min(0.45, Math.max(0.18, sceneDur * 0.14));
    const outDur = outSec / sceneDur;
    const exitK = clamp01((p - (1 - outDur)) / outDur);
    const anim = preset.anim;
    const baseY = H * (ratio === '16:9' ? 0.46 : 0.47) - layout.blockH / 2;

    // accent rule above the block
    const ruleW = W * 0.09;
    const ruleIn = ease.outCubic(clamp01(p / 0.5));
    ctx.save();
    ctx.globalAlpha = 0.75 * ruleIn * (1 - exitK);
    ctx.fillStyle = preset.palette.glow;
    ctx.fillRect(W / 2 - (ruleW * ruleIn) / 2, baseY - layout.size * 0.75, ruleW * ruleIn, Math.max(2, H * 0.0035));
    ctx.restore();

    let wordIndex = 0;
    const totalWords = Math.max(1, layout.lines.reduce((n, l) => n + l.words.length, 0));
    const stagger = (inDur * 0.55) / totalWords;

    layout.lines.forEach((line, li) => {
      const y = baseY + li * layout.lineH + layout.lineH * 0.5;
      const lineProgressBase = wordIndex;
      let cursor = layout.rtl ? W / 2 + line.width / 2 : W / 2 - line.width / 2;
      ctx.save();
      ctx.textBaseline = 'middle';
      ctx.direction = layout.rtl ? 'rtl' : 'ltr';
      line.words.forEach((word, wi) => {
        const local = clamp01((p - (lineProgressBase + wi) * stagger) / (inDur * 0.62));
        const e = ease.outCubic(local);
        const ePop = ease.outBack(clamp01(local * 1.15));
        let alpha = e;
        let dx = 0;
        let dy = (1 - e) * layout.size * 0.42;
        let scale = 1;

        if (anim === 'slide') { dx = (1 - e) * W * 0.085 * (li % 2 === 0 ? 1 : -1) * (layout.rtl ? -1 : 1); dy = 0; }
        if (anim === 'pop') { scale = 0.82 + 0.18 * ePop; dy = (1 - e) * layout.size * 0.18; }
        if (anim === 'scale') { scale = 1.1 - 0.1 * e; alpha = e; }
        if (anim === 'fade') { dy = (1 - e) * layout.size * 0.1; }

        if (exitK > 0) {
          alpha *= 1 - exitK;
          dy -= exitK * layout.size * 0.25;
        }

        const x = cursor + (layout.rtl ? -word.width / 2 : word.width / 2);
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.translate(x + dx, y + dy);
        if (scale !== 1) ctx.scale(scale, scale);
        ctx.font = word.emph ? fontString(layout.size * 1.02, Math.min(1000, layout.weight + 100), layout.family) : fontString(layout.size, layout.weight, layout.family);
        ctx.textAlign = 'center';
        if (word.emph) {
          ctx.fillStyle = preset.palette.glow;
          ctx.shadowColor = preset.palette.glow;
          ctx.shadowBlur = layout.size * 0.35;
        } else {
          ctx.fillStyle = preset.palette.text;
          ctx.shadowColor = 'rgba(0,0,0,0.55)';
          ctx.shadowBlur = layout.size * 0.14;
        }
        ctx.fillText(word.text, 0, 0);
        ctx.restore();

        cursor += (layout.rtl ? -1 : 1) * (word.width + layout.space);
        wordIndex++;
      });
      ctx.restore();
      wordIndex = lineProgressBase + line.words.length;
    });
    return totalWords;
  }

  /* ---------------- public ---------------- */
  function dims(ratio) { return RATIOS[ratio] || RATIOS['9:16']; }

  function timeline(scenes) {
    let acc = 0;
    return scenes.map((s) => {
      const start = acc;
      const dur = Math.max(0.8, Number(s.duration) || 3);
      acc += dur;
      return { start, end: acc, dur };
    });
  }

  function prepare(ctx, W, H, state) {
    const key = state.ratio + '|' + state.preset.id + '|' + state.scenes.map((s) => s.text + ':' + s.duration).join('~');
    if (state.cache && state.cache.key === key) return state.cache;
    const tl = timeline(state.scenes);
    const layouts = state.scenes.map((s) => layoutScene(ctx, s.text, W, H, state.preset, state.ratio));
    state.cache = { key, tl, layouts, total: tl.length ? tl[tl.length - 1].end : 0 };
    return state.cache;
  }

  function draw(ctx, W, H, t, state) {
    const cache = prepare(ctx, W, H, state);
    const preset = state.preset;
    const total = cache.total;
    const safeT = isFinite(t) ? t : 0;
    const time = Math.max(0, Math.min(safeT, isFinite(total) ? total : 0));

    let idx = cache.tl.findIndex((s) => time >= s.start && time < s.end);
    if (idx < 0) idx = time >= total ? cache.tl.length - 1 : 0;
    const scene = cache.tl[idx];
    const p = scene ? clamp01((time - scene.start) / scene.dur) : 0;

    ctx.save();
    ctx.clearRect(0, 0, W, H);
    const bgFn = BG[preset.bg] || BG.grid;
    bgFn(ctx, W, H, time, preset, idx * 977 + 13);

    const layout = cache.layouts[idx];
    if (layout && layout.lines.length) drawSceneText(ctx, W, H, preset, layout, p, time, state.ratio, scene ? scene.dur : 3);

    // scene cut transition
    const fade = 0.18;
    let cut = 0;
    if (p < fade) cut = 1 - p / fade;
    if (p > 1 - fade) cut = Math.max(cut, (p - (1 - fade)) / fade);
    if (idx === 0 && p < fade) cut = Math.min(cut, 1 - p / fade);
    if (cut > 0) {
      ctx.globalAlpha = cut * 0.92;
      ctx.fillStyle = '#040405';
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }

    // vignette
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.28, W / 2, H / 2, Math.max(W, H) * 0.78);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);

    // grain
    const pat = ctx.createPattern(noisePattern(), 'repeat');
    if (pat) {
      ctx.save();
      ctx.globalAlpha = 0.05;
      ctx.translate((time * 60) % 96, (time * 37) % 96);
      ctx.fillStyle = pat;
      ctx.fillRect(-96, -96, W + 192, H + 192);
      ctx.restore();
    }

    // progress line
    const pw = total > 0 ? Math.min(1, time / total) : 0;
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.fillRect(0, H - Math.max(3, H * 0.004), W, Math.max(3, H * 0.004));
    ctx.fillStyle = preset.palette.glow;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(0, H - Math.max(3, H * 0.004), W * pw, Math.max(3, H * 0.004));
    ctx.globalAlpha = 1;

    ctx.restore();
    return { index: idx, progress: p, total };
  }

  window.Renderer = { dims, timeline, draw, prepare, RATIOS, isArabic };
})();

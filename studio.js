/* Scene studio renderer: layered parallax backgrounds, vector characters,
   camera moves, captions and light/particle effects. Pure Canvas 2D. */
(function () {
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const ease = {
    outCubic: (t) => 1 - Math.pow(1 - t, 3),
    inOut: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2)
  };

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const PALETTES = {
    office: { sky0: '#0d0f14', sky1: '#1a1f28', far: '#141a22', mid: '#1d242e', near: '#0a0c10', accent: '#d9be8a', glow: '#ffd9a0' },
    city: { sky0: '#05060f', sky1: '#131a33', far: '#0d1226', mid: '#111830', near: '#05070d', accent: '#d9be8a', glow: '#8fb7ff' },
    studio: { sky0: '#0b0b0d', sky1: '#17161a', far: '#141317', mid: '#1c1b20', near: '#08080a', accent: '#e8d7b0', glow: '#ffe9c0' },
    space: { sky0: '#04050c', sky1: '#0b1030', far: '#0a0f2a', mid: '#101638', near: '#04050c', accent: '#d9be8a', glow: '#a9c4ff' },
    nature: { sky0: '#0a0f12', sky1: '#152422', far: '#101c1a', mid: '#16261f', near: '#070d0b', accent: '#d9be8a', glow: '#ffd9a0' }
  };

  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.max(0, Math.min(255, ((n >> 16) & 255) + amt));
    const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
    const b = Math.max(0, Math.min(255, (n & 255) + amt));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function rounded(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  /* ---------------- backgrounds (layered, parallax) ---------------- */
  function bgOffice(ctx, W, H, t, cam) {
    const p = PALETTES.office;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, p.sky0); g.addColorStop(1, p.sky1);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    // far: window with city lights
    ctx.save();
    ctx.translate(-cam.px * 0.25, -cam.py * 0.2);
    const winW = W * 0.42, winH = H * 0.42, winX = W * 0.08, winY = H * 0.1;
    ctx.fillStyle = '#0a1524';
    rounded(ctx, winX, winY, winW, winH, W * 0.02); ctx.fill();
    const rnd = mulberry32(7);
    for (let i = 0; i < 26; i++) {
      const bx = winX + rnd() * winW, by = winY + winH * (0.45 + rnd() * 0.55);
      ctx.fillStyle = 'rgba(255,214,150,' + (0.10 + rnd() * 0.35) + ')';
      ctx.fillRect(bx, by, winW * 0.02, winH * 0.05);
    }
    ctx.strokeStyle = 'rgba(217,190,138,0.30)'; ctx.lineWidth = Math.max(2, W * 0.006);
    ctx.strokeRect(winX, winY, winW, winH);
    ctx.beginPath(); ctx.moveTo(winX + winW / 2, winY); ctx.lineTo(winX + winW / 2, winY + winH); ctx.stroke();
    ctx.restore();

    // mid: desk + lamp
    ctx.save();
    ctx.translate(-cam.px * 0.5, -cam.py * 0.4);
    ctx.fillStyle = p.mid;
    ctx.fillRect(0, H * 0.72, W, H * 0.28);
    ctx.fillStyle = '#222a35';
    rounded(ctx, W * 0.52, H * 0.70, W * 0.4, H * 0.03, W * 0.012); ctx.fill();
    // lamp glow
    const lg = ctx.createRadialGradient(W * 0.78, H * 0.62, 0, W * 0.78, H * 0.62, W * 0.22);
    lg.addColorStop(0, 'rgba(255,214,150,0.35)'); lg.addColorStop(1, 'rgba(255,214,150,0)');
    ctx.fillStyle = lg; ctx.fillRect(W * 0.5, H * 0.35, W * 0.5, H * 0.5);
    ctx.restore();

    // near: plant silhouette
    ctx.save();
    ctx.translate(cam.px * 0.9, cam.py * 0.7);
    ctx.fillStyle = p.near;
    ctx.beginPath();
    ctx.ellipse(W * 0.1, H * 0.94, W * 0.06, H * 0.03, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i - 2.5) * 0.22 + Math.sin(t * 0.7 + i) * 0.03;
      ctx.beginPath();
      ctx.ellipse(W * 0.1 + Math.cos(a) * W * 0.035, H * 0.9 + Math.sin(a) * H * 0.06, W * 0.013, H * 0.038, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function bgCity(ctx, W, H, t, cam) {
    const p = PALETTES.city;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, p.sky0); g.addColorStop(0.55, p.sky1); g.addColorStop(1, '#080b16');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    // moon
    ctx.save();
    ctx.translate(-cam.px * 0.15, -cam.py * 0.1);
    const mg = ctx.createRadialGradient(W * 0.74, H * 0.18, 0, W * 0.74, H * 0.18, W * 0.09);
    mg.addColorStop(0, 'rgba(255,246,220,0.95)'); mg.addColorStop(0.35, 'rgba(255,246,220,0.25)'); mg.addColorStop(1, 'rgba(255,246,220,0)');
    ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(W * 0.74, H * 0.18, W * 0.09, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // skyline layers
    const layers = [
      { n: 9, h: 0.26, y: 0.72, col: p.far, par: 0.3, lit: 0.20 },
      { n: 7, h: 0.34, y: 0.80, col: p.mid, par: 0.55, lit: 0.35 },
      { n: 5, h: 0.44, y: 0.90, col: p.near, par: 0.9, lit: 0.10 }
    ];
    layers.forEach((L, li) => {
      ctx.save();
      ctx.translate(-cam.px * L.par, -cam.py * L.par * 0.6);
      const rnd = mulberry32(100 + li);
      let x = -W * 0.1;
      for (let i = 0; i < L.n; i++) {
        const bw = W * (0.1 + rnd() * 0.1);
        const bh = H * L.h * (0.5 + rnd() * 0.7);
        const by = H * L.y - bh;
        ctx.fillStyle = L.col;
        ctx.fillRect(x, by, bw, bh + H);
        // windows
        const cols = Math.max(2, Math.floor(bw / (W * 0.028)));
        const rows = Math.max(3, Math.floor(bh / (H * 0.045)));
        for (let c = 0; c < cols; c++) {
          for (let r = 0; r < rows; r++) {
            if (rnd() > 0.45) continue;
            const wx = x + W * 0.012 + c * (bw - W * 0.02) / cols;
            const wy = by + H * 0.012 + r * (bh - H * 0.02) / rows;
            ctx.fillStyle = 'rgba(255,214,150,' + (L.lit * (0.4 + rnd() * 0.8)).toFixed(2) + ')';
            ctx.fillRect(wx, wy, W * 0.012, H * 0.012);
          }
        }
        x += bw + W * 0.012;
      }
      ctx.restore();
    });

    // street glow
    const sg = ctx.createLinearGradient(0, H * 0.8, 0, H);
    sg.addColorStop(0, 'rgba(143,183,255,0)'); sg.addColorStop(1, 'rgba(143,183,255,0.10)');
    ctx.fillStyle = sg; ctx.fillRect(0, H * 0.8, W, H * 0.2);
  }

  function bgStudio(ctx, W, H, t, cam) {
    const p = PALETTES.studio;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, p.sky0); g.addColorStop(1, p.sky1);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(-cam.px * 0.3, -cam.py * 0.2);
    // cyclorama arc
    ctx.fillStyle = '#1b1a20';
    ctx.beginPath();
    ctx.moveTo(W * 0.08, H * 0.78);
    ctx.quadraticCurveTo(W * 0.5, H * 0.5, W * 0.92, H * 0.78);
    ctx.lineTo(W * 0.92, H); ctx.lineTo(W * 0.08, H); ctx.closePath(); ctx.fill();
    // softbox glows
    [[0.16, 0.22], [0.84, 0.22]].forEach(([x, y], i) => {
      const rg = ctx.createRadialGradient(W * x, H * y, 0, W * x, H * y, W * 0.3);
      rg.addColorStop(0, 'rgba(255,233,192,' + (0.16 + 0.04 * Math.sin(t * 0.8 + i)) + ')');
      rg.addColorStop(1, 'rgba(255,233,192,0)');
      ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
    });
    // floor line
    ctx.strokeStyle = 'rgba(232,215,176,0.18)'; ctx.lineWidth = Math.max(2, W * 0.003);
    ctx.beginPath(); ctx.moveTo(0, H * 0.78); ctx.lineTo(W, H * 0.78); ctx.stroke();
    ctx.restore();
  }

  function bgSpace(ctx, W, H, t, cam) {
    const p = PALETTES.space;
    const g = ctx.createRadialGradient(W * 0.5, H * 0.35, 0, W * 0.5, H * 0.35, Math.max(W, H) * 0.8);
    g.addColorStop(0, p.sky1); g.addColorStop(1, p.sky0);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    // stars (twinkle)
    const rnd = mulberry32(31);
    ctx.save();
    ctx.translate(-cam.px * 0.2, -cam.py * 0.2);
    for (let i = 0; i < 160; i++) {
      const x = rnd() * W, y = rnd() * H * 0.9, r = W * (0.0008 + rnd() * 0.0018);
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * (0.6 + rnd()) + i));
      ctx.globalAlpha = tw * 0.9;
      ctx.fillStyle = i % 7 === 0 ? '#ffe9c0' : '#dfe9ff';
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // planet
    ctx.save();
    ctx.translate(-cam.px * 0.45, -cam.py * 0.35);
    const pg = ctx.createRadialGradient(W * 0.78, H * 0.68, W * 0.02, W * 0.8, H * 0.7, W * 0.3);
    pg.addColorStop(0, '#2a3b6b'); pg.addColorStop(0.6, '#16204a'); pg.addColorStop(1, '#0a0f2a');
    ctx.fillStyle = pg;
    ctx.beginPath(); ctx.arc(W * 0.8, H * 0.72, W * 0.26, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(169,196,255,0.25)'; ctx.lineWidth = W * 0.006;
    ctx.beginPath(); ctx.ellipse(W * 0.8, H * 0.72, W * 0.38, W * 0.09, -0.35, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  function bgNature(ctx, W, H, t, cam) {
    const p = PALETTES.nature;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0b1420'); g.addColorStop(0.5, '#1b2a33'); g.addColorStop(1, p.near);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    // sun glow
    ctx.save();
    ctx.translate(-cam.px * 0.2, -cam.py * 0.2);
    const sg = ctx.createRadialGradient(W * 0.7, H * 0.24, 0, W * 0.7, H * 0.24, W * 0.3);
    sg.addColorStop(0, 'rgba(255,217,160,0.55)'); sg.addColorStop(1, 'rgba(255,217,160,0)');
    ctx.fillStyle = sg; ctx.fillRect(0, 0, W, H);
    ctx.restore();

    // hills
    const layers = [
      { y: 0.62, amp: 0.05, col: '#12241f', par: 0.3 },
      { y: 0.72, amp: 0.06, col: '#0e1c18', par: 0.55 },
      { y: 0.84, amp: 0.05, col: '#07110e', par: 0.9 }
    ];
    layers.forEach((L, li) => {
      ctx.save();
      ctx.translate(-cam.px * L.par, 0);
      ctx.fillStyle = L.col;
      ctx.beginPath();
      ctx.moveTo(-W * 0.1, H);
      for (let x = -W * 0.1; x <= W * 1.1; x += W * 0.05) {
        const y = H * L.y + Math.sin(x / W * 6 + li * 2) * H * L.amp;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W * 1.1, H); ctx.closePath(); ctx.fill();
      ctx.restore();
    });

    // trees
    ctx.save();
    ctx.translate(-cam.px * 0.7, 0);
    const rnd = mulberry32(53);
    for (let i = 0; i < 6; i++) {
      const x = W * (0.05 + i * 0.18) + rnd() * W * 0.04;
      const baseY = H * (0.86 + rnd() * 0.04);
      const hgt = H * (0.10 + rnd() * 0.06);
      ctx.fillStyle = '#040a08';
      ctx.fillRect(x - W * 0.006, baseY - hgt, W * 0.012, hgt);
      ctx.beginPath();
      ctx.moveTo(x, baseY - hgt * 1.9);
      ctx.lineTo(x - W * 0.055, baseY - hgt * 0.85);
      ctx.lineTo(x + W * 0.055, baseY - hgt * 0.85);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  const BACKGROUNDS = { office: bgOffice, city: bgCity, studio: bgStudio, space: bgSpace, nature: bgNature };

  /* ---------------- characters ---------------- */
  const CHARS = {
    host: { skin: '#e8b48c', hair: '#241a14', cloth: '#2f3b52', accent: '#d9be8a', style: 'short' },
    guest: { skin: '#c98b62', hair: '#1a1512', cloth: '#4a2f3a', accent: '#e8d7b0', style: 'bun' },
    narrator: { skin: '#d9a077', hair: '#2b2118', cloth: '#22303a', accent: '#d9be8a', style: 'cap' }
  };

  function drawCharacter(ctx, cx, baseY, height, opts) {
    const c = CHARS[opts.id] || CHARS.host;
    const t = opts.t;
    const speaking = opts.speaking;
    const scale = height / 300;
    const energy = typeof opts.energy === 'number' ? Math.max(0, Math.min(1, opts.energy)) : 0;
    const breathe = Math.sin(t * 1.6 + (opts.phase || 0)) * (0.012 + energy * 0.018);
    const sway = Math.sin(t * 0.8 + (opts.phase || 0)) * 0.01;

    ctx.save();
    ctx.translate(cx, baseY);
    ctx.scale(scale * (1 + breathe), scale * (1 + breathe));
    ctx.rotate(sway * (opts.facing || 1));

    const bodyH = 150, headR = 34;
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(0, 6, 62, 12, 0, 0, Math.PI * 2); ctx.fill();

    // legs
    ctx.fillStyle = '#14181f';
    ctx.fillRect(-24, -bodyH * 0.42, 20, bodyH * 0.42);
    ctx.fillRect(6, -bodyH * 0.42, 20, bodyH * 0.42);

    // body
    ctx.fillStyle = c.cloth;
    rounded(ctx, -34, -bodyH - 10, 68, bodyH + 10, 20); ctx.fill();
    // collar accent
    ctx.fillStyle = c.accent;
    ctx.globalAlpha = 0.85;
    rounded(ctx, -12, -bodyH - 4, 24, 16, 6); ctx.fill();
    ctx.globalAlpha = 1;

    // arms
    const gesture = (speaking ? Math.sin(t * 3.2) * (0.12 + energy * 0.42) : Math.sin(t * 1.1) * 0.05);
    [[-1, gesture], [1, -gesture * 0.6]].forEach(([side, g]) => {
      ctx.save();
      ctx.translate(side * 36, -bodyH + 16);
      ctx.rotate(side * (0.16 + g));
      ctx.fillStyle = shade(c.cloth, -18);
      rounded(ctx, -8, 0, 16, 72, 8); ctx.fill();
      ctx.fillStyle = c.skin;
      ctx.beginPath(); ctx.arc(0, 76, 9, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    });

    // neck + head (head nods with the live audio level)
    ctx.translate(0, -energy * 3.5);
    ctx.fillStyle = c.skin;
    ctx.fillRect(-9, -bodyH - 30, 18, 24);
    ctx.beginPath(); ctx.arc(0, -bodyH - 52, headR, 0, Math.PI * 2); ctx.fill();

    // hair
    ctx.fillStyle = c.hair;
    if (c.style === 'bun') {
      ctx.beginPath(); ctx.arc(0, -bodyH - 78, headR * 0.85, Math.PI, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(0, -bodyH - 92, headR * 0.34, 0, Math.PI * 2); ctx.fill();
    } else if (c.style === 'cap') {
      ctx.beginPath(); ctx.arc(0, -bodyH - 70, headR * 0.95, Math.PI, Math.PI * 2); ctx.fill();
      ctx.fillRect(-headR, -bodyH - 72, headR * 2, 10);
    } else {
      ctx.beginPath(); ctx.arc(0, -bodyH - 66, headR * 0.98, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
    }

    // face
    const blink = (Math.sin(t * 1.7 + (opts.phase || 0)) > 0.97) ? 0.15 : 1;
    ctx.fillStyle = '#1a1210';
    ctx.beginPath(); ctx.ellipse(-11, -bodyH - 56, 3.6, 3.6 * blink, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(11, -bodyH - 56, 3.6, 3.6 * blink, 0, 0, Math.PI * 2); ctx.fill();

    // mouth: driven by the live audio level (opts.mouth), not a random sine
    const mouthAmt = typeof opts.mouth === 'number'
      ? Math.max(0, Math.min(1, opts.mouth))
      : (speaking ? Math.abs(Math.sin(t * 9 + (opts.phase || 0))) : 0);
    const open = 1.4 + mouthAmt * 9;
    ctx.fillStyle = '#5a2b26';
    ctx.beginPath(); ctx.ellipse(0, -bodyH - 40, 7, open, 0, 0, Math.PI * 2); ctx.fill();

    ctx.restore();
  }

  /* ---------------- captions ---------------- */
  function drawCaption(ctx, W, H, text, progress, preset) {
    const words = String(text || '').replace(/\*/g, '').split(/\s+/).filter(Boolean);
    if (!words.length) return;
    const size = Math.round(Math.min(W, H) * 0.042);
    ctx.save();
    ctx.font = '700 ' + size + 'px CairoLocal, Cairo, sans-serif';
    ctx.direction = /[\u0600-\u06FF]/.test(text) ? 'rtl' : 'ltr';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const maxW = W * 0.84;
    const lines = [];
    let line = [];
    let lineW = 0;
    const space = ctx.measureText(' ').width;
    words.forEach((w) => {
      const ww = ctx.measureText(w).width;
      if (lineW + (line.length ? space : 0) + ww > maxW && line.length) { lines.push({ words: line, w: lineW }); line = []; lineW = 0; }
      lineW += (line.length ? space : 0) + ww;
      line.push({ text: w, w: ww });
    });
    if (line.length) lines.push({ words: line, w: lineW });

    const lineH = size * 1.45;
    const blockH = lines.length * lineH;
    const padX = size * 0.9, padY = size * 0.55;
    const boxW = Math.min(W * 0.92, Math.max.apply(null, lines.map((l) => l.w)) + padX * 2);
    const boxH = blockH + padY * 2;
    const boxX = (W - boxW) / 2;
    const boxY = H - boxH - H * 0.055;

    ctx.globalAlpha = 0.72;
    ctx.fillStyle = '#07070a';
    rounded(ctx, boxX, boxY, boxW, boxH, size * 0.55); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(217,190,138,0.25)';
    ctx.lineWidth = Math.max(1, W * 0.0016);
    rounded(ctx, boxX, boxY, boxW, boxH, size * 0.55); ctx.stroke();

    const totalWords = words.length;
    const spoken = clamp01(progress) * totalWords;
    let idx = 0;
    lines.forEach((l, li) => {
      const y = boxY + padY + lineH * (li + 0.5);
      let cursor = W / 2 + l.w / 2;
      l.words.forEach((w) => {
        const active = idx < spoken;
        ctx.fillStyle = active ? preset.palette.glow : 'rgba(240,238,232,0.62)';
        ctx.fillText(w.text, cursor - w.w / 2, y);
        cursor -= w.w + space;
        idx++;
      });
    });
    ctx.restore();
  }

  /* ---------------- main ---------------- */
  function draw(ctx, W, H, t, state) {
    const scenes = state.scenes || [];
    const tl = window.Renderer.timeline(scenes);
    const total = tl.length ? tl[tl.length - 1].end : 0;
    const time = Math.max(0, Math.min(isFinite(t) ? t : 0, total));
    let idx = tl.findIndex((s) => time >= s.start && time < s.end);
    if (idx < 0) idx = time >= total ? tl.length - 1 : 0;
    const scene = scenes[idx] || { line: '', background: 'office', characters: [], camera: 'zoomIn', effect: 'light' };
    const span = tl[idx] || { start: 0, dur: 1 };
    const p = clamp01((time - span.start) / Math.max(0.1, span.dur));
    const preset = state.preset || window.getPreset('tech');

    const cam = { px: 0, py: 0, zoom: 1 };
    const camMove = scene.camera || 'zoomIn';
    if (camMove === 'zoomIn') cam.zoom = 1 + 0.07 * ease.inOut(p);
    else if (camMove === 'zoomOut') cam.zoom = 1.07 - 0.07 * ease.inOut(p);
    else if (camMove === 'panLeft') cam.px = -W * 0.07 * ease.inOut(p);
    else if (camMove === 'panRight') cam.px = W * 0.07 * ease.inOut(p);

    ctx.save();
    ctx.fillStyle = '#05060a';
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(cam.zoom * 1.08, cam.zoom * 1.08);
    ctx.translate(-W / 2 + cam.px, -H / 2);

    const bgFn = BACKGROUNDS[scene.background] || bgOffice;
    bgFn(ctx, W, H, time, cam);

    // characters — lip-sync from the real audio level
    const chars = Array.isArray(scene.characters) && scene.characters.length ? scene.characters : ['host'];
    const baseY = H * 0.79;
    const charH = H * 0.42;
    const lvl = (state.lipsync !== false && window.AudioEngine && window.AudioEngine.level)
      ? window.AudioEngine.level() : 0;
    if (chars.length === 1) {
      drawCharacter(ctx, W * 0.5, baseY, charH, { id: chars[0], t: time, speaking: true, phase: 0, mouth: lvl, energy: lvl });
    } else {
      drawCharacter(ctx, W * 0.3, baseY, charH * 0.94, { id: chars[0], t: time, speaking: true, phase: 0, facing: 1, mouth: lvl, energy: lvl });
      drawCharacter(ctx, W * 0.7, baseY, charH * 0.94, { id: chars[1] || 'guest', t: time, speaking: false, phase: 1.7, facing: -1, mouth: lvl * 0.15, energy: lvl * 0.4 });
    }

    // light / particle effects
    if (scene.effect === 'particles' || scene.effect === 'dust') {
      const rnd = mulberry32(91);
      for (let i = 0; i < 40; i++) {
        const x = (rnd() * W + Math.sin(time * 0.3 + i) * W * 0.02) % W;
        const y = ((rnd() * H - time * H * 0.02) % H + H) % H;
        ctx.globalAlpha = 0.10 + rnd() * 0.25;
        ctx.fillStyle = preset.palette.glow;
        ctx.beginPath(); ctx.arc(x, y, W * (0.001 + rnd() * 0.002), 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    if (scene.effect === 'light') {
      const lg = ctx.createLinearGradient(0, 0, W * 0.6, H);
      lg.addColorStop(0, 'rgba(255,233,192,0.12)');
      lg.addColorStop(1, 'rgba(255,233,192,0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(W * 0.1, 0); ctx.lineTo(W * 0.42, 0); ctx.lineTo(W * 0.62, H); ctx.lineTo(0, H);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();

    // scene cut fade
    const fade = 0.12;
    let cut = 0;
    if (p < fade) cut = 1 - p / fade;
    if (p > 1 - fade) cut = Math.max(cut, (p - (1 - fade)) / fade);
    if (cut > 0) { ctx.globalAlpha = cut * 0.9; ctx.fillStyle = '#040405'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }

    // vignette
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.8);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);

    if (state.captions !== false) drawCaption(ctx, W, H, scene.line || '', p, preset);

    // progress
    const pw = total > 0 ? Math.min(1, time / total) : 0;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, H - Math.max(3, H * 0.004), W, Math.max(3, H * 0.004));
    ctx.fillStyle = preset.palette.glow;
    ctx.fillRect(0, H - Math.max(3, H * 0.004), W * pw, Math.max(3, H * 0.004));
    ctx.restore();
    return { index: idx, progress: p, total };
  }

  window.Studio = { draw, CHARS, BACKGROUNDS: Object.keys(BACKGROUNDS), PALETTES };
})();

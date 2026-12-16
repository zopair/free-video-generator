/* mg-kit.js — drawing helpers for the motion-graphics engine.
   Arabic text is drawn on a 2D canvas with ctx.direction = 'rtl' and
   ctx.textAlign = 'right', measured and shrunk by fitText() so it never
   overflows, then handed to Pixi as a texture. No string reversing anywhere.
   The Character Story figure is our own SVG (head, torso, two arms, two legs,
   expressions) drawn in code, so it carries no third-party licence.
   Fonts: Cairo, SIL Open Font License 1.1 — free for commercial use and for
   bundling inside a sold application (the licence only forbids selling the
   font itself). */
(function () {
  'use strict';

  /* ---------------- Arabic text ---------------- */

  function measure(ctx, text, font) {
    ctx.font = font;
    return ctx.measureText(text).width;
  }

  // Shrinks the font until the line fits maxWidth. Never truncates silently:
  // returns the size actually used so the caller can react.
  function fitText(ctx, text, maxWidth, opts) {
    var o = opts || {};
    var weight = o.weight || '700';
    var family = o.family || 'Cairo, sans-serif';
    var size = o.size || 64;
    var min = o.min || 18;
    var line = String(text || '');
    var font;
    while (size > min) {
      font = weight + ' ' + Math.round(size) + 'px ' + family;
      if (measure(ctx, line, font) <= maxWidth) break;
      size -= 2;
    }
    font = weight + ' ' + Math.round(size) + 'px ' + family;
    return { size: Math.round(size), font: font, width: measure(ctx, line, font) };
  }

  function textTexture(text, opts) {
    var o = opts || {};
    var size = o.size || 64;
    var maxW = o.maxWidth || 900;
    var pad = 12;
    var c = document.createElement('canvas');
    var g = c.getContext('2d');
    var fit = fitText(g, text, maxW - pad * 2, { size: size, weight: o.weight || '700', family: o.family, min: o.min || 16 });
    var w = Math.ceil(Math.max(fit.width, 40) + pad * 2);
    var h = Math.ceil(fit.size * (o.lineHeight || 1.45) + pad * 2);
    c.width = w; c.height = h;
    g = c.getContext('2d');
    g.direction = 'rtl';
    g.textAlign = 'right';
    g.textBaseline = 'middle';
    if (o.shadow) {
      g.shadowColor = o.shadow.color || 'rgba(0,0,0,0.55)';
      g.shadowBlur = o.shadow.blur || 12;
      g.shadowOffsetY = o.shadow.y || 3;
    }
    if (o.stroke) {
      g.lineWidth = o.stroke.width || 6;
      g.strokeStyle = o.stroke.color || '#000';
      g.strokeText(String(text || ''), w - pad, h / 2);
    }
    g.fillStyle = o.color || '#ffffff';
    g.font = fit.font;
    g.fillText(String(text || ''), w - pad, h / 2);
    return { texture: PIXI.Texture.from(c), width: w, height: h, fontSize: fit.size };
  }

  /* ---------------- our own SVG character ---------------- */

  var SKIN = '#f2c49b', SKIN_D = '#d9a074', HAIR = '#2b2118', SHIRT = '#2f6fd0', SHIRT_D = '#255ba9', PANTS = '#243247';

  function mouthPath(pose) {
    if (pose === 'talking') return 'M196 268 q24 26 48 0 q-24 12 -48 0';
    if (pose === 'smile') return 'M196 262 q24 22 48 0';
    if (pose === 'thinking') return 'M200 268 q20 6 40 -2';
    return 'M200 266 q20 12 40 0';
  }

  function armPath(pose) {
    if (pose === 'pointing') return { l: { d: 'M150 360 L112 452', hx: 112, hy: 452 }, r: { d: 'M350 360 L420 300', hx: 420, hy: 300 } };
    if (pose === 'presenting') return { l: { d: 'M150 360 L96 424', hx: 96, hy: 424 }, r: { d: 'M350 360 L404 424', hx: 404, hy: 424 } };
    if (pose === 'thinking') return { l: { d: 'M150 360 L118 448', hx: 118, hy: 448 }, r: { d: 'M350 360 L344 286', hx: 344, hy: 286 } };
    if (pose === 'smile') return { l: { d: 'M150 356 L104 420', hx: 104, hy: 420 }, r: { d: 'M350 356 L396 420', hx: 396, hy: 420 } };
    return { l: { d: 'M150 360 L120 452', hx: 120, hy: 452 }, r: { d: 'M350 360 L380 452', hx: 380, hy: 452 } };
  }

  function characterSvg(pose, colors) {
    var c = colors || {};
    var skin = c.skin || SKIN, skinD = c.skinD || SKIN_D, hair = c.hair || HAIR;
    var shirt = c.shirt || SHIRT, shirtD = c.shirtD || SHIRT_D, pants = c.pants || PANTS;
    var a = armPath(pose);
    var eyesClosed = pose === 'smile';
    return '' +
      '<svg xmlns="http://www.w3.org/2000/svg" width="520" height="760" viewBox="0 0 520 760">' +
      '<ellipse cx="250" cy="726" rx="132" ry="20" fill="#000" opacity="0.28"/>' +
      // legs
      '<rect x="196" y="560" width="52" height="150" rx="24" fill="' + pants + '"/>' +
      '<rect x="272" y="560" width="52" height="150" rx="24" fill="' + pants + '"/>' +
      '<rect x="186" y="700" width="74" height="26" rx="12" fill="#15181f"/>' +
      '<rect x="262" y="700" width="74" height="26" rx="12" fill="#15181f"/>' +
      // torso
      '<rect x="150" y="330" width="200" height="250" rx="64" fill="' + shirt + '"/>' +
      '<rect x="150" y="330" width="200" height="250" rx="64" fill="url(#shade)"/>' +
      // arms
      '<path d="' + a.l.d + '" stroke="' + shirtD + '" stroke-width="40" stroke-linecap="round" fill="none"/>' +
      '<path d="' + a.r.d + '" stroke="' + shirtD + '" stroke-width="40" stroke-linecap="round" fill="none"/>' +
      '<circle cx="' + a.l.hx + '" cy="' + a.l.hy + '" r="21" fill="' + skin + '"/>' +
      '<circle cx="' + a.r.hx + '" cy="' + a.r.hy + '" r="21" fill="' + skin + '"/>' +
      // neck + head
      '<rect x="222" y="300" width="56" height="46" rx="18" fill="' + skinD + '"/>' +
      '<ellipse cx="250" cy="228" rx="104" ry="112" fill="' + skin + '"/>' +
      '<path d="M146 208 q10 -104 104 -104 q94 0 104 104 q-30 -46 -104 -46 q-74 0 -104 46z" fill="' + hair + '"/>' +
      // ears
      '<ellipse cx="146" cy="238" rx="16" ry="22" fill="' + skinD + '"/>' +
      '<ellipse cx="354" cy="238" rx="16" ry="22" fill="' + skinD + '"/>' +
      // eyes
      (eyesClosed
        ? '<path d="M196 232 q18 12 36 0" stroke="#221c16" stroke-width="7" fill="none" stroke-linecap="round"/>' +
          '<path d="M288 232 q18 12 36 0" stroke="#221c16" stroke-width="7" fill="none" stroke-linecap="round"/>'
        : '<ellipse cx="214" cy="232" rx="13" ry="16" fill="#fff"/><ellipse cx="214" cy="232" rx="7" ry="9" fill="#221c16"/>' +
          '<ellipse cx="306" cy="232" rx="13" ry="16" fill="#fff"/><ellipse cx="306" cy="232" rx="7" ry="9" fill="#221c16"/>') +
      // brows
      '<path d="M196 200 q18 -10 36 0" stroke="' + hair + '" stroke-width="7" fill="none" stroke-linecap="round"/>' +
      '<path d="M288 200 q18 -10 36 0" stroke="' + hair + '" stroke-width="7" fill="none" stroke-linecap="round"/>' +
      // mouth
      '<path d="' + mouthPath(pose) + '" stroke="#8d3b3b" stroke-width="7" fill="' + (pose === 'talking' ? '#8d3b3b' : 'none') + '" stroke-linecap="round"/>' +
      '<defs><linearGradient id="shade" x1="0" y1="0" x2="1" y2="0">' +
      '<stop offset="0" stop-color="#000" stop-opacity="0.18"/><stop offset="0.55" stop-color="#000" stop-opacity="0"/></linearGradient></defs>' +
      '</svg>';
  }

  function svgTexture(pose, colors) {
    var url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(characterSvg(pose, colors));
    return url;
  }

  function loadSvg(url) {
    return new Promise(function (res, rej) {
      var img = new Image();
      img.onload = function () {
        var c = document.createElement('canvas');
        c.width = img.width || 520; c.height = img.height || 760;
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        res({ texture: PIXI.Texture.from(c), w: c.width, h: c.height });
      };
      img.onerror = function () { rej(new Error('svg-load-failed')); };
      img.src = url;
    });
  }

  window.MGKit = {
    fitText: fitText,
    textTexture: textTexture,
    characterSvg: characterSvg,
    svgTexture: svgTexture,
    loadSvg: loadSvg,
    POSES: ['idle', 'talking', 'pointing', 'presenting', 'thinking', 'smile']
  };
})();

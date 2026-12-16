/* avatar-rig.js — character states for the compositor.
   Builds the character node from Fluent Emoji 3D artwork (MIT) and drives five
   states: talking, pointing, thinking, smiling, greeting. Poses are built by
   combining several emoji plus motion — the artwork is a single render per emoji
   with no separate limbs, so this is a pose composite, not a skeletal rig.
   Lip motion is driven by the real audio level from AudioEngine.level(). */
(function () {
  'use strict';

  var ACCENTS = {
    pointing: 'megaphone',
    greeting: 'handshake',
    thinking: 'speech_balloon',
    smiling: 'sparkles',
    talking: null
  };

  function build(shot, W, H, tex) {
    if (!window.PIXI) return null;
    var base = tex[shot.char] || tex.char_man;
    if (!base) return null;

    var box = new PIXI.Container();
    box._rigged = true;
    box._state = shot.state || 'talking';
    box._t0 = 0;

    // shadow on the floor
    var shadow = new PIXI.Graphics();
    shadow.ellipse(0, 0, W * 0.16, H * 0.022).fill({ color: 0x000000, alpha: 0.42 });
    shadow.y = H * 0.842;
    shadow.x = W * 0.5;
    box.addChild(shadow);
    box._shadow = shadow;

    var pivot = new PIXI.Container();
    pivot.x = W * 0.5;
    pivot.y = H * 0.82;
    box.addChild(pivot);
    box._pivot = pivot;

    var body = new PIXI.Sprite(base);
    body.anchor.set(0.5, 1);
    var targetH = H * 0.42;
    var ratio = (base.width / base.height) || 1;
    body.height = targetH;
    body.width = targetH * ratio;
    if (body.width > W * 0.68) { body.width = W * 0.68; body.height = body.width / ratio; }
    pivot.addChild(body);
    box._body = body;
    box._baseH = body.height;
    box._baseW = body.width;
    box._sx = body.scale.x;
    box._sy = body.scale.y;

    var slug = ACCENTS[box._state];
    if (slug && tex[slug]) {
      var accent = new PIXI.Sprite(tex[slug]);
      accent.anchor.set(0.5);
      accent.width = accent.height = W * 0.13;
      accent.x = box._state === 'pointing' ? W * 0.20 : W * 0.20;
      accent.y = -H * 0.20;
      accent.blendMode = 'normal';
      pivot.addChild(accent);
      box._accent = accent;
    }
    return box;
  }

  function update(node, t, level, dt) {
    if (!node || !node._pivot) return;
    var state = node._state || 'talking';
    var body = node._body;
    var pivot = node._pivot;
    var accent = node._accent;

    // shared breathing + speech pulse
    var breath = Math.sin(t * 1.9) * 0.006;
    var speak = Math.max(0, Math.min(1, level));

    var bob = breath - speak * 0.030;
    var sx = 1 + speak * 0.045;
    var sy = 1 - speak * 0.030;
    var tilt = Math.sin(t * 1.1) * 0.012;
    var lean = 0;
    var bounce = 0;

    if (state === 'thinking') {
      tilt = Math.sin(t * 0.65) * 0.045;
      lean = -0.012;
      bob += Math.sin(t * 0.9) * 0.004;
    } else if (state === 'greeting') {
      bounce = Math.abs(Math.sin(t * 2.6)) * 0.018;
      tilt = Math.sin(t * 2.6) * 0.020;
    } else if (state === 'pointing') {
      lean = 0.018 + Math.sin(t * 2.2) * 0.006;
      tilt = -0.020;
    } else if (state === 'smiling') {
      sx += Math.sin(t * 1.6) * 0.012;
      sy += Math.sin(t * 1.6) * 0.010;
    }

    body.scale.set((node._sx || 1) * sx, (node._sy || 1) * sy);
    body.y = 0;
    pivot.y = H0(node) * 0.82 + bob * H0(node) - bounce * H0(node);
    pivot.rotation = tilt + lean;

    if (node._shadow) {
      var k = 1 - speak * 0.10;
      node._shadow.scale.set(k, k);
      node._shadow.alpha = 0.42 - speak * 0.08;
      node._shadow.y = H0(node) * 0.842 - bounce * H0(node);
    }

    if (accent) {
      if (state === 'greeting') {
        accent.rotation = Math.sin(t * 6.0) * 0.42;
        accent.y = -H0(node) * 0.16;
      } else if (state === 'pointing') {
        accent.rotation = -0.15 + Math.sin(t * 3.0) * 0.06;
        accent.x = W0(node) * 0.185 + Math.sin(t * 3.0) * W0(node) * 0.012;
        accent.y = -H0(node) * 0.30;
      } else if (state === 'thinking') {
        accent.x = W0(node) * 0.175;
        accent.y = -H0(node) * (0.34 + Math.sin(t * 0.8) * 0.010);
        accent.alpha = 0.55 + Math.abs(Math.sin(t * 0.8)) * 0.45;
      } else if (state === 'smiling') {
        accent.rotation = Math.sin(t * 1.8) * 0.25;
        accent.x = W0(node) * 0.19;
        accent.y = -H0(node) * 0.30;
        accent.alpha = 0.6 + Math.abs(Math.sin(t * 1.8)) * 0.4;
      }
    }
  }

  // the rig keeps the frame size on the node so update() stays frame-independent
  function W0(node) { return node._W || 1080; }
  function H0(node) { return node._H || 1920; }

  var _build = build;
  function buildWithSize(shot, W, H, tex) {
    var node = _build(shot, W, H, tex);
    if (node) { node._W = W; node._H = H; }
    return node;
  }

  window.AvatarRig = {
    build: buildWithSize,
    update: update,
    STATES: ['talking', 'pointing', 'thinking', 'smiling', 'greeting']
  };
})();

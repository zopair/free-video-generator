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

  // Returns plain sprites that the compositor adds straight to the camera layer.
  // A wrapper container here is what silently swallowed the character before, so
  // there is no wrapper: two sprites, added directly, exactly like the objects.
  function build(shot, W, H, tex) {
    if (!window.PIXI) return null;
    var base = tex[shot.char] || tex.char_man;
    if (!base) { window.__avatarErr = 'no-texture:' + shot.char; return null; }

    var node = { state: shot.state || 'talking', accent: null };

    var body = new PIXI.Sprite(base);
    body.anchor.set(0.5, 1);
    var targetH = H * 0.42;
    var ratio = (base.width / base.height) || 1;
    body.height = targetH;
    body.width = targetH * ratio;
    if (body.width > W * 0.68) { body.width = W * 0.68; body.height = body.width / ratio; }
    body.x = W * 0.5;
    body.y = H * 0.82;
    node.body = body;
    node._sx = body.scale.x;
    node._sy = body.scale.y;
    node._baseY = H * 0.82;

    var slug = ACCENTS[node.state];
    if (slug && tex[slug]) {
      var accent = new PIXI.Sprite(tex[slug]);
      accent.anchor.set(0.5);
      accent.width = accent.height = W * 0.13;
      accent.x = W * 0.79;
      accent.y = H * 0.52;
      node.accent = accent;
    }
    return node;
  }

  function update(node, t, level, dt) {
    if (!node || !node.body) return;
    var state = node.state || 'talking';
    var body = node.body;
    var accent = node.accent;
    var H = node._H || 1920, W = node._W || 1080;
    var speak = Math.max(0, Math.min(1, level));

    var breath = Math.sin(t * 1.9) * 0.006;
    var bob = breath - speak * 0.030;
    var sx = 1 + speak * 0.045;
    var sy = 1 - speak * 0.030;
    var tilt = Math.sin(t * 1.1) * 0.012;
    var lean = 0, bounce = 0;

    if (state === 'thinking') { tilt = Math.sin(t * 0.65) * 0.045; lean = -0.012; }
    else if (state === 'greeting') { bounce = Math.abs(Math.sin(t * 2.6)) * 0.018; tilt = Math.sin(t * 2.6) * 0.020; }
    else if (state === 'pointing') { lean = 0.018 + Math.sin(t * 2.2) * 0.006; tilt = -0.020; }
    else if (state === 'smiling') { sx += Math.sin(t * 1.6) * 0.012; sy += Math.sin(t * 1.6) * 0.010; }

    body.scale.set((node._sx || 1) * sx, (node._sy || 1) * sy);
    body.x = W * 0.5;
    body.y = node._baseY + bob * H - bounce * H;
    body.rotation = tilt + lean;

    if (accent) {
      if (state === 'greeting') { accent.rotation = Math.sin(t * 6.0) * 0.42; accent.y = H * 0.52; accent.x = W * 0.79; }
      else if (state === 'pointing') { accent.rotation = -0.15 + Math.sin(t * 3.0) * 0.06; accent.y = H * 0.60; accent.x = W * 0.79 + Math.sin(t * 3.0) * W * 0.012; }
      else if (state === 'thinking') { accent.y = H * 0.42 + Math.sin(t * 0.8) * H * 0.010; accent.alpha = 0.55 + Math.abs(Math.sin(t * 0.8)) * 0.45; }
      else if (state === 'smiling') { accent.rotation = Math.sin(t * 1.8) * 0.25; accent.alpha = 0.6 + Math.abs(Math.sin(t * 1.8)) * 0.4; }
    }
  }

  // the rig keeps the frame size on the node so update() stays frame-independent
  function W0(node) { return node._W || 1080; }
  function H0(node) { return node._H || 1920; }

  function buildWithSize(shot, W, H, tex) {
    var node = build(shot, W, H, tex);
    if (node) { node._W = W; node._H = H; }
    return node;
  }

  window.AvatarRig = {
    build: buildWithSize,
    update: update,
    STATES: ['talking', 'pointing', 'thinking', 'smiling', 'greeting']
  };
})();

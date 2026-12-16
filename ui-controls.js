/* ui-controls.js — layout fixes and the manual per-scene overrides.
   Fixes the clipped app title in the top bar on narrow phones, adds the four
   TTS style choices, and appends a state + transition control to every scene
   card so each scene can be steered by hand. Keeps the simple surface: the
   extra controls live inside the existing "متقدم" section. */
(function () {
  'use strict';

  var STYLE_KEYS = [
    ['formal', 'رسمي'],
    ['excited', 'متحمس سريع'],
    ['deep', 'عميق'],
    ['youth', 'شبابي']
  ];

  var STATES = [
    ['', 'تلقائي'],
    ['talking', 'بتتكلم'],
    ['pointing', 'بتشاور'],
    ['thinking', 'بتفكر'],
    ['smiling', 'بتضحك'],
    ['greeting', 'بتسلّم']
  ];

  var TRANSITIONS = [
    ['', 'تلقائي'],
    ['cross-dissolve', 'تلاشي'],
    ['flash-zoom', 'وميض وتقريب'],
    ['slide-blur', 'انزلاق ضبابي'],
    ['whip-pan', 'تحويل سريع'],
    ['zoom-punch', 'اندفاع'],
    ['fade-white', 'أبيض']
  ];

  function injectCss() {
    var css = [
      '.app-header, header.topbar, .topbar { display: flex; align-items: center; gap: 8px; flex-wrap: nowrap; }',
      '.brand { flex: 1 1 auto; min-width: 0; overflow: hidden; }',
      '.brand-text { flex: 1 1 auto; min-width: 0; overflow: hidden; }',
      '.brand-text strong { font-size: clamp(13px, 3.8vw, 17px); max-width: 100%; white-space: nowrap; overflow: visible; text-overflow: clip; }',
      '.brand-text span { font-size: clamp(10px, 2.8vw, 12px); max-width: 100%; white-space: nowrap; overflow: visible; text-overflow: clip; }',
      '.brand-mark { flex: 0 0 auto; }',
      '#btnLang, .app-header button, .topbar button { flex: 0 0 auto; }',
      '.uc-row { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 8px; }',
      '.uc-row label { flex: 1 1 140px; min-width: 0; display: flex; flex-direction: column; gap: 4px; font-size: 0.72rem; color: var(--muted); }',
      '.uc-row select { width: 100%; }'
    ].join('\n');
    var el = document.createElement('style');
    el.id = 'uc-style';
    el.textContent = css;
    document.head.appendChild(el);
  }

  function makeSelect(pairs, value, onChange) {
    var s = document.createElement('select');
    pairs.forEach(function (p) {
      var o = document.createElement('option');
      o.value = p[0]; o.textContent = p[1];
      s.appendChild(o);
    });
    s.value = value;
    s.addEventListener('change', function () { onChange(s.value); });
    return s;
  }

  function setOverride(i, patch) {
    var api = window.__vfg;
    if (!api || !api.state || !api.state.scenes[i]) return;
    var sc = api.state.scenes[i];
    sc.override = sc.override || {};
    Object.keys(patch).forEach(function (k) {
      if (patch[k] === '' || patch[k] == null) delete sc.override[k];
      else sc.override[k] = patch[k];
    });
    api.state.scenesDirty = true;
    try { localStorage.setItem('vfg.state.v2', JSON.stringify(api.state)); } catch (e) { /* ignore */ }
    if (api.drawPoster) api.drawPoster();
  }

  function decorateScenes() {
    var wrap = document.getElementById('scenes');
    var api = window.__vfg;
    if (!wrap || !api || !api.state) return;
    var cards = wrap.children;
    for (var i = 0; i < cards.length; i++) {
      var card = cards[i];
      if (!card || card.querySelector('[data-uc]')) continue;
      var scene = api.state.scenes[i];
      if (!scene) continue;
      var ov = scene.override || {};
      var row = document.createElement('div');
      row.className = 'uc-row';
      row.setAttribute('data-uc', '1');

      var l1 = document.createElement('label');
      l1.textContent = 'حالة الشخصية';
      l1.appendChild(makeSelect(STATES, ov.state || '', function (v) { setOverride(i, { state: v }); }));

      var l2 = document.createElement('label');
      l2.textContent = 'الانتقال';
      l2.appendChild(makeSelect(TRANSITIONS, ov.transition || '', function (v) { setOverride(i, { transition: v }); }));

      row.appendChild(l1);
      row.appendChild(l2);
      card.appendChild(row);
    }
  }

  function addStyleControl() {
    var api = window.__vfg;
    if (!api || !api.state || document.getElementById('ttsStyle')) return;
    var scenes = document.getElementById('scenes');
    if (!scenes) return;
    var host = scenes.parentNode;
    var row = document.createElement('div');
    row.className = 'uc-row';
    var label = document.createElement('label');
    label.textContent = 'أسلوب الصوت';
    var sel = makeSelect(STYLE_KEYS, api.state.ttsStyle || 'formal', function (v) {
      api.state.ttsStyle = v;
      if (window.AudioEngineX) window.AudioEngineX.setStyle(v);
      try { localStorage.setItem('vfg.state.v2', JSON.stringify(api.state)); } catch (e) { /* ignore */ }
    });
    sel.id = 'ttsStyle';
    label.appendChild(sel);
    row.appendChild(label);
    host.insertBefore(row, scenes);
    if (window.AudioEngineX) window.AudioEngineX.setStyle(api.state.ttsStyle || 'formal');
  }

  function boot() {
    injectCss();
    var tries = 0;
    var timer = setInterval(function () {
      tries++;
      if (!window.__vfg || !document.getElementById('scenes')) {
        if (tries > 100) clearInterval(timer);
        return;
      }
      clearInterval(timer);
      addStyleControl();
      decorateScenes();
      var wrap = document.getElementById('scenes');
      if (wrap && window.MutationObserver) {
        new MutationObserver(function () { decorateScenes(); }).observe(wrap, { childList: true });
      }
    }, 120);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();

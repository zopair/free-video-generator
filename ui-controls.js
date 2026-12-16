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

      if ((api.state.mode || '3d') === 'real') {
        card.appendChild(photoRowFor(i, scene));
      } else {
        var old = card.querySelector('[data-uc-photo]');
        if (old) old.remove();
      }
    }
  }

  function addModeControl() {
    var api = window.__vfg;
    if (!api || !api.state || document.getElementById('modeSelect')) return;
    var scenes = document.getElementById('scenes');
    if (!scenes) return;
    var host = scenes.parentNode;
    var row = document.createElement('div');
    row.className = 'uc-row';
    var label = document.createElement('label');
    label.textContent = 'نوع المشاهد';
    var sel = makeSelect([['3d', 'رسوم 3D'], ['real', 'مشاهد واقعية (صورك)']], api.state.mode || '3d', function (v) {
      api.state.mode = v;
      try { localStorage.setItem('vfg.state.v2', JSON.stringify(api.state)); } catch (e) { /* ignore */ }
      if (api.drawPoster) api.drawPoster();
      decorateScenes();
    });
    sel.id = 'modeSelect';
    label.appendChild(sel);
    row.appendChild(label);

    // automatic image fetching: off by default, needs the network
    var label2 = document.createElement('label');
    label2.textContent = 'جلب صور تلقائي (يحتاج إنترنت)';
    var sel2 = makeSelect([['off', 'مقفول'], ['on', 'مفعّل']], api.state.autoFetch ? 'on' : 'off', function (v) {
      api.state.autoFetch = v === 'on';
      if (window.RealCinema) window.RealCinema.autoFetch = api.state.autoFetch;
      try { localStorage.setItem('vfg.state.v2', JSON.stringify(api.state)); } catch (e) { /* ignore */ }
      if (api.state.autoFetch) {
        if (window.AudioEngine && window.AudioEngine.notify) {
          window.AudioEngine.notify('الجلب التلقائي محتاج إنترنت. الصور اللي بتختارها من هاتفك بتشتغل أوفلاين 100%.');
        }
      }
    });
    sel2.id = 'autoFetchSelect';
    label2.appendChild(sel2);
    row.appendChild(label2);

    host.insertBefore(row, scenes);
  }

  function photoRowFor(i, scene) {
    var row = document.createElement('div');
    row.className = 'uc-row';
    row.setAttribute('data-uc-photo', '1');
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-soft btn-small';
    var has = window.RealCinema && window.RealCinema.has(i);
    btn.textContent = has ? 'تغيير صورة المشهد ✓' : 'اختر صورة من الهاتف';
    var input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.style.display = 'none';
    input.addEventListener('change', function () {
      var f = input.files && input.files[0];
      if (!f) return;
      var fr = new FileReader();
      fr.onload = function () {
        if (window.RealCinema) window.RealCinema.setPhoto(i, String(fr.result));
        btn.textContent = 'تغيير صورة المشهد ✓';
        var api = window.__vfg;
        if (api && api.drawPoster) api.drawPoster();
      };
      fr.readAsDataURL(f);
    });
    btn.addEventListener('click', function () { input.click(); });
    row.appendChild(btn);
    row.appendChild(input);
    return row;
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
      addModeControl();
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

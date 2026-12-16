/* App shell: state, editor UI, preview player, export flow, PWA wiring. */
(function () {
  const t = (k) => window.I18N.t(k);
  const STORAGE_KEY = 'vfg.state.v1';

  const DEFAULT_SCRIPT = [
    { text: 'ثلاث خطوات بس تفصلك عن فيديو احترافي', duration: 3.2 },
    { text: 'اكتب السكريبت، اختر القالب، واضغط تصدير', duration: 3.6 },
    { text: 'كل حاجة بتتم على جهازك *مجانا*', duration: 3.0 }
  ];

  const state = {
    lang: 'ar',
    ratio: '9:16',
    presetId: 'tech',
    music: true,
    volume: 0.7,
    ttsRate: 1,
    quality: '720',
    scenes: []
  };

  const QUALITIES = [
    { id: '1080', height: 1920, label: '1080p' },
    { id: '720', height: 1280, label: '720p' },
    { id: '540', height: 960, label: '540p' }
  ];

  let playing = false;
  let playRaf = null;
  let playStart = 0;
  let cancelExport = false;
  let exporting = false;
  let installEvent = null;
  let lastResult = null;
  let voiceBusy = false;

  const $ = (id) => document.getElementById(id);

  /* ---------- native (Capacitor) detection ---------- */
  const NATIVE = !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());

  function nativePlugin(name) {
    const C = window.Capacitor;
    if (!C) return null;
    if (C.Plugins && C.Plugins[name]) return C.Plugins[name];
    if (typeof C.registerPlugin === 'function') {
      try { return C.registerPlugin(name); } catch (e) { /* not registered */ }
    }
    return null;
  }

  async function blobToBase64(blob) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  async function saveNativeVideo(blob, name) {
    const plugin = nativePlugin('MediaSaver');
    if (!plugin) return false;
    try {
      const base64 = await blobToBase64(blob);
      const res = await plugin.save({
        fileName: name,
        mimeType: blob.type || 'video/mp4',
        base64,
        folder: 'Movies'
      });
      toast(t('savedTo') + ': ' + (res && res.path ? res.path : 'Movies/' + name));
      return true;
    } catch (err) {
      toast(t('exportFailed') + (err && err.message ? ' (' + err.message + ')' : ''));
      return false;
    }
  }
  const canvas = $('stage');
  const ctx = canvas.getContext('2d', { alpha: false });

  /* ---------------- persistence ---------------- */
  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        lang: state.lang, ratio: state.ratio, presetId: state.presetId,
        music: state.music, volume: state.volume, ttsRate: state.ttsRate, quality: state.quality,
        scenes: state.scenes.map((s) => ({ text: s.text, duration: s.duration }))
      }));
    } catch (e) { /* storage may be full or blocked */ }
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (data && Array.isArray(data.scenes) && data.scenes.length) {
        state.scenes = data.scenes.map((s, i) => ({ id: 's' + i, text: String(s.text || ''), duration: Number(s.duration) || 3 }));
        state.ratio = data.ratio || state.ratio;
        state.presetId = data.presetId || state.presetId;
        state.music = data.music !== false;
        state.volume = typeof data.volume === 'number' ? data.volume : state.volume;
        state.ttsRate = data.ttsRate || 1;
        state.quality = data.quality || state.quality;
        state.lang = data.lang || state.lang;
        return true;
      }
    } catch (e) { /* ignore corrupt state */ }
    return false;
  }

  /* ---------------- render state ---------------- */
  function appState() {
    return {
      scenes: state.scenes.map((s) => ({ text: s.text, duration: s.duration })),
      preset: window.getPreset(state.presetId),
      ratio: state.ratio,
      music: state.music
    };
  }

  function totalDuration() {
    return state.scenes.reduce((a, s) => a + Math.max(0.8, Number(s.duration) || 3), 0);
  }

  function fmtTime(sec) {
    const s = Math.max(0, Math.round(sec));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  function outputDims() {
    const [w, h] = Renderer.dims(state.ratio);
    const q = QUALITIES.find((x) => x.id === state.quality) || QUALITIES[1];
    const scale = q.height / h;
    return [Math.round(w * scale / 2) * 2, Math.round(h * scale / 2) * 2];
  }

  function applyCanvasSize() {
    const [w, h] = outputDims();
    canvas.width = w;
    canvas.height = h;
    const maxH = window.innerWidth >= 900 ? window.innerHeight * 0.58 : window.innerHeight * 0.46;
    const maxW = (canvas.parentElement.clientWidth || window.innerWidth) - 8;
    const scale = Math.min(maxW / w, maxH / h);
    canvas.style.width = Math.round(w * scale) + 'px';
    canvas.style.height = Math.round(h * scale) + 'px';
  }

  function drawFrame(time) {
    const [w, h] = outputDims();
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    Renderer.draw(ctx, w, h, time, appState());
  }

  function drawPoster() {
    const total = totalDuration();
    const poster = Math.min(1.1, Math.max(0.35, total * 0.35));
    drawFrame(poster);
  }

  function refreshMeta() {
    $('metaDuration').textContent = fmtTime(totalDuration());
    $('metaScenes').textContent = state.scenes.length + ' ' + t('scenesWord');
    const best = window.Exporter.pick('auto');
    $('metaFormat').textContent = best ? best.label : '—';
    $('chipRatio').textContent = state.ratio;
    const preset = window.getPreset(state.presetId);
    $('chipPreset').textContent = preset.name[window.I18N.lang] || preset.name.ar;
  }

  /* ---------------- scenes UI ---------------- */
  function renderScenes() {
    const wrap = $('scenes');
    wrap.textContent = '';
    state.scenes.forEach((scene, i) => {
      const card = document.createElement('div');
      card.className = 'scene';

      const head = document.createElement('div');
      head.className = 'scene-index';
      const label = document.createElement('span');
      label.textContent = t('sceneLabel') + ' ' + (i + 1);
      const actions = document.createElement('div');
      actions.style.display = 'flex';
      actions.style.gap = '6px';

      const up = document.createElement('button');
      up.className = 'icon-btn';
      up.type = 'button';
      up.textContent = '↑';
      up.title = t('moveUp');
      up.disabled = i === 0;
      up.addEventListener('click', () => moveScene(i, -1));

      const down = document.createElement('button');
      down.className = 'icon-btn';
      down.type = 'button';
      down.textContent = '↓';
      down.title = t('moveDown');
      down.disabled = i === state.scenes.length - 1;
      down.addEventListener('click', () => moveScene(i, 1));

      const del = document.createElement('button');
      del.className = 'icon-btn danger';
      del.type = 'button';
      del.textContent = '✕';
      del.title = t('deleteScene');
      del.disabled = state.scenes.length === 1;
      del.addEventListener('click', () => removeScene(i));

      actions.append(up, down, del);
      head.append(label, actions);

      const ta = document.createElement('textarea');
      ta.value = scene.text;
      ta.placeholder = t('scenePlaceholder');
      ta.rows = 2;
      ta.addEventListener('input', () => {
        scene.text = ta.value;
        autoGrow(ta);
        save();
        drawPoster();
      });

      const foot = document.createElement('div');
      foot.className = 'scene-foot';
      const dur = document.createElement('div');
      dur.className = 'dur-control';
      const range = document.createElement('input');
      range.type = 'range';
      range.min = '1';
      range.max = '12';
      range.step = '0.2';
      range.value = String(scene.duration);
      const val = document.createElement('span');
      val.className = 'dur-value';
      val.textContent = Number(scene.duration).toFixed(1) + 's';
      range.addEventListener('input', () => {
        scene.duration = Number(range.value);
        val.textContent = Number(scene.duration).toFixed(1) + 's';
        save();
        refreshMeta();
        drawPoster();
      });
      dur.append(range, val);
      foot.append(dur);

      card.append(head, ta, foot);
      wrap.appendChild(card);
      requestAnimationFrame(() => autoGrow(ta));
    });
  }

  function autoGrow(ta) {
    ta.style.height = 'auto';
    ta.style.height = Math.max(68, ta.scrollHeight) + 'px';
  }

  function addScene() {
    state.scenes.push({ id: 's' + Date.now(), text: '', duration: 3 });
    save();
    renderScenes();
    refreshMeta();
    drawPoster();
  }

  function removeScene(i) {
    if (state.scenes.length === 1) return;
    state.scenes.splice(i, 1);
    save();
    renderScenes();
    refreshMeta();
    drawPoster();
  }

  function moveScene(i, dir) {
    const j = i + dir;
    if (j < 0 || j >= state.scenes.length) return;
    const tmp = state.scenes[i];
    state.scenes[i] = state.scenes[j];
    state.scenes[j] = tmp;
    save();
    renderScenes();
    drawPoster();
  }

  /* ---------------- presets UI ---------------- */
  function renderPresets() {
    const wrap = $('presets');
    wrap.textContent = '';
    window.PRESETS.forEach((p) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset';
      btn.setAttribute('aria-pressed', String(p.id === state.presetId));
      const sw = document.createElement('div');
      sw.className = 'swatch';
      sw.style.background = 'radial-gradient(120% 120% at 30% 20%, ' + p.palette.glow2 + '55, transparent 60%), linear-gradient(160deg, ' + p.palette.bg1 + ', ' + p.palette.bg0 + ')';
      const name = document.createElement('strong');
      name.textContent = p.name[window.I18N.lang] || p.name.ar;
      const desc = document.createElement('small');
      desc.textContent = p.desc[window.I18N.lang] || p.desc.ar;
      btn.append(sw, name, desc);
      btn.addEventListener('click', () => {
        state.presetId = p.id;
        if (document.fonts && document.fonts.load) {
          const fam = p.font.ar.replace(/'/g, '');
          document.fonts.load('600 40px ' + fam).then(() => drawPoster()).catch(() => {});
        }
        save();
        renderPresets();
        refreshMeta();
        drawPoster();
      });
      wrap.appendChild(btn);
    });
  }

  /* ---------------- ratios UI ---------------- */
  const RATIOS = [
    { id: '9:16', label: '9:16', w: 16, h: 28, note: { ar: 'شورتس / ريلز', en: 'Shorts / Reels' } },
    { id: '16:9', label: '16:9', w: 30, h: 17, note: { ar: 'يوتيوب', en: 'YouTube' } },
    { id: '1:1', label: '1:1', w: 24, h: 24, note: { ar: 'مربع', en: 'Square' } }
  ];

  function renderRatios() {
    const wrap = $('ratios');
    wrap.textContent = '';
    RATIOS.forEach((r) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ratio';
      btn.setAttribute('aria-pressed', String(r.id === state.ratio));
      const frame = document.createElement('span');
      frame.className = 'frame';
      frame.style.width = r.w + 'px';
      frame.style.height = r.h + 'px';
      const lbl = document.createElement('span');
      lbl.textContent = r.label;
      const note = document.createElement('small');
      note.style.color = 'inherit';
      note.style.opacity = '0.7';
      note.textContent = r.note[window.I18N.lang] || r.note.ar;
      btn.append(frame, lbl, note);
      btn.addEventListener('click', () => {
        state.ratio = r.id;
        save();
        renderRatios();
        refreshMeta();
        applyCanvasSize();
        drawPoster();
      });
      wrap.appendChild(btn);
    });
  }

  /* ---------------- quality UI ---------------- */
  function renderQuality() {
    const wrap = $('quality');
    wrap.textContent = '';
    QUALITIES.forEach((q) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ratio';
      btn.setAttribute('aria-pressed', String(q.id === state.quality));
      btn.textContent = q.label;
      btn.addEventListener('click', () => {
        state.quality = q.id;
        save();
        renderQuality();
        applyCanvasSize();
        drawPoster();
      });
      wrap.appendChild(btn);
    });
  }

  /* ---------------- preview player ---------------- */
  function stopPlayback() {
    playing = false;
    if (playRaf) { cancelAnimationFrame(playRaf); playRaf = null; }
    window.AudioEngine.stopMusic();
    window.AudioEngine.tts.stop();
    $('stageOverlay').classList.remove('hidden');
    $('btnPlay').querySelector('span[aria-hidden]').textContent = '▶';
  }

  async function playPreview() {
    if (playing) { stopPlayback(); drawPoster(); return; }
    await window.AudioEngine.resume();
    const total = totalDuration();
    playing = true;
    $('stageOverlay').classList.add('hidden');
    const tl = Renderer.timeline(state.scenes);
    if (state.music) window.AudioEngine.startMusic(window.getPreset(state.presetId).music, tl.map((s) => s.start));
    const voice = window.AudioEngine.getVoiceBuffer();
    if (voice) window.AudioEngine.playVoiceBuffer(voice);
    playStart = performance.now();
    const loop = () => {
      if (!playing) return;
      const time = (performance.now() - playStart) / 1000;
      if (time >= total) {
        drawFrame(total - 0.02);
        stopPlayback();
        return;
      }
      drawFrame(time);
      playRaf = requestAnimationFrame(loop);
    };
    playRaf = requestAnimationFrame(loop);
  }

  /* ---------------- export ---------------- */
  function setSheetMode(mode, data) {
    const sheet = $('exportSheet');
    const fill = $('progressFill');
    const text = $('progressText');
    const title = $('sheetTitle');
    const note = $('sheetNote');
    sheet.hidden = false;
    $('btnCancelExport').hidden = mode !== 'running';
    $('btnShare').hidden = mode !== 'done';
    $('btnCloseSheet').hidden = mode !== 'done' && mode !== 'error';
    if (mode === 'running') {
      title.textContent = t('exporting');
      note.textContent = t('exportNote');
      fill.style.width = '0%';
      text.textContent = '0%';
    } else if (mode === 'done') {
      title.textContent = t('doneTitle');
      const mb = (data.bytes / (1024 * 1024)).toFixed(1);
      note.textContent = data.label + ' · ' + fmtTime(data.duration) + ' · ' + t('sizeLabel') + ' ' + mb + ' MB — ' + t('doneNote');
      fill.style.width = '100%';
      text.textContent = '100%';
      const shareBtn = $('btnShare');
      if (NATIVE) {
        shareBtn.textContent = '⬇ ' + t('saveNative');
        shareBtn.onclick = () => saveNativeVideo(data.blob, data.name);
      } else if (data.canShare) {
        shareBtn.textContent = t('share');
        shareBtn.onclick = async () => {
          try { await window.Exporter.share(data.blob, data.name, t('appTitle')); } catch (e) { /* user cancelled */ }
        };
      } else {
        shareBtn.textContent = '⬇ ' + t('share');
        shareBtn.onclick = () => window.Exporter.download(data.blob, data.name);
      }
    } else if (mode === 'error') {
      title.textContent = data && data.message ? data.message : t('exportFailed');
      note.textContent = '';
      $('btnCancelExport').hidden = true;
    }
  }

  async function startExport() {
    if (exporting) return;
    const hasText = state.scenes.some((s) => String(s.text).trim().length);
    if (!hasText) { toast(t('emptyScript')); return; }
    stopPlayback();
    exporting = true;
    cancelExport = false;
    $('btnExport').disabled = true;
    setSheetMode('running');
    const [w, h] = outputDims();
    applyCanvasSize();
    let wakeLock = null;
    try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { /* optional */ }
    try {
      const res = await window.Exporter.exportVideo({
        canvas, state: appState(), W: w, H: h, fps: 30, prefer: 'auto',
        onProgress: (p) => {
          const pct = Math.round(p * 100);
          $('progressFill').style.width = pct + '%';
          $('progressText').textContent = pct + '%';
        },
        shouldCancel: () => cancelExport
      });
      if (res.cancelled) {
        setSheetMode('error', { message: t('exportCancelled') });
        return;
      }
      const name = window.Exporter.fileName(res.ext);
      lastResult = res;
      setSheetMode('done', {
        bytes: res.bytes, duration: res.duration, label: res.label,
        name, blob: res.blob, canShare: await window.Exporter.canShareFiles(res.blob, name)
      });
      drawPoster();
    } catch (err) {
      setSheetMode('error', { message: t('exportFailed') + (err && err.message ? ' (' + err.message + ')' : '') });
    } finally {
      exporting = false;
      $('btnExport').disabled = false;
      if (wakeLock) { try { await wakeLock.release(); } catch (e) {} }
    }
  }

  /* ---------------- toast ---------------- */
  let toastTimer = null;
  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 3600);
  }

  /* ---------------- install + SW + network ---------------- */
  function setupInstall() {
    if (NATIVE) {
      $('btnInstall').hidden = true;
      $('apkLink').hidden = true;
      return;
    }
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      installEvent = e;
      $('btnInstall').hidden = false;
    });
    window.addEventListener('appinstalled', () => {
      $('btnInstall').hidden = true;
      toast(t('installDone'));
    });
    $('btnInstall').addEventListener('click', async () => {
      if (installEvent) {
        installEvent.prompt();
        try { await installEvent.userChoice; } catch (e) {}
        installEvent = null;
        $('btnInstall').hidden = true;
        return;
      }
      toast(t('installIosHint'));
    });
    const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (!standalone && isIos) $('btnInstall').hidden = false;
  }

  function setupSW() {
    if (NATIVE) return;
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('service-worker.js').catch(() => {});
    });
  }

  function setupNetwork() {
    window.addEventListener('offline', () => toast(t('offline')));
    window.addEventListener('online', () => toast(t('online')));
  }

  /* ---------------- language ---------------- */
  function applyLang() {
    window.I18N.set(state.lang);
    $('btnLang').textContent = state.lang === 'ar' ? 'EN' : 'ع';
    renderScenes();
    renderPresets();
    renderRatios();
    renderQuality();
    refreshMeta();
    drawPoster();
  }

  /* ---------------- wire up ---------------- */
  function bind() {
    $('btnAddScene').addEventListener('click', addScene);
    $('btnPlay').addEventListener('click', playPreview);
    $('btnPlayBig').addEventListener('click', playPreview);
    $('btnExport').addEventListener('click', startExport);
    $('btnLang').addEventListener('click', () => {
      state.lang = state.lang === 'ar' ? 'en' : 'ar';
      save();
      applyLang();
    });
    $('btnCancelExport').addEventListener('click', () => { cancelExport = true; });
    $('btnCloseSheet').addEventListener('click', () => { $('exportSheet').hidden = true; });

    $('btnSpeak').addEventListener('click', () => {
      if (window.AudioEngine.tts.supported !== true) { toast(t('ttsUnsupported')); return; }
      const voice = window.AudioEngine.tts.pickVoice(state.lang === 'ar' ? 'ar' : 'en');
      if (state.lang === 'ar' && !voice) toast(t('noArabicVoice'));
      window.AudioEngine.tts.speak(state.scenes.map((s) => s.text), { rate: state.ttsRate, lang: state.lang === 'ar' ? 'ar' : 'en' });
    });
    $('ttsRate').addEventListener('input', (e) => {
      state.ttsRate = Number(e.target.value);
      save();
    });

    $('musicOn').addEventListener('change', (e) => {
      state.music = e.target.checked;
      window.AudioEngine.setMusicOn(state.music);
      save();
    });
    $('volume').addEventListener('input', (e) => {
      state.volume = Number(e.target.value);
      window.AudioEngine.setVolume(state.volume);
      save();
    });

    $('btnRecVoice').addEventListener('click', async () => {
      if (voiceBusy) return;
      voiceBusy = true;
      const btn = $('btnRecVoice');
      btn.disabled = true;
      const stateEl = $('voiceState');
      try {
        await window.AudioEngine.resume();
        stateEl.textContent = t('voiceRecording');
        const total = totalDuration();
        const wasMusic = state.music;
        window.AudioEngine.setMusicOn(false);
        playPreview();
        await window.AudioEngine.recordVoice(total, (p) => {
          $('progressFill').style.width = Math.round(p * 100) + '%';
        });
        stopPlayback();
        window.AudioEngine.setMusicOn(wasMusic);
        stateEl.textContent = t('voiceReady');
        $('btnClearVoice').hidden = false;
      } catch (err) {
        stateEl.textContent = t('voiceNone');
        toast(t('micDenied'));
      } finally {
        btn.disabled = false;
        voiceBusy = false;
      }
    });
    $('btnClearVoice').addEventListener('click', () => {
      window.AudioEngine.clearVoice();
      $('btnClearVoice').hidden = true;
      $('voiceState').textContent = t('voiceNone');
    });

    document.addEventListener('langchange', () => { refreshMeta(); });

    window.addEventListener('resize', () => { applyCanvasSize(); drawPoster(); });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && playing) stopPlayback();
    });
  }

  function init() {
    const had = load();
    if (!had) {
      state.scenes = DEFAULT_SCRIPT.map((s, i) => ({ id: 's' + i, text: s.text, duration: s.duration }));
    }
    $('ttsRate').value = String(state.ttsRate);
    $('musicOn').checked = state.music;
    $('volume').value = String(state.volume);
    window.AudioEngine.setVolume(state.volume);
    bind();
    applyCanvasSize();
    applyLang();
    setupInstall();
    setupSW();
    setupNetwork();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => { applyCanvasSize(); drawPoster(); });
    }
    window.__vfg = { state, drawFrame, drawPoster, startExport, totalDuration, appState };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

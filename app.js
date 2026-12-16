/* App: one prompt -> one video. Scenes, durations and highlights are derived from the text. */
(function () {
  const t = (k) => window.I18N.t(k);
  const STORAGE_KEY = 'vfg.state.v2';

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
    for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    return btoa(bin);
  }

  const VIDEO_TYPES = [
    { id: 'story', name: { ar: 'قصة قصيرة', en: 'Story' } },
    { id: 'ad', name: { ar: 'إعلان منتج', en: 'Product ad' } },
    { id: 'tutorial', name: { ar: 'تعليمي', en: 'Tutorial' } },
    { id: 'dialogue', name: { ar: 'حوار', en: 'Dialogue' } }
  ];
  const TYPE_LOOK = {
    story: { bgs: ['nature', 'city', 'space', 'office'], chars: [['narrator'], ['narrator'], ['guest'], ['narrator']], cams: ['zoomIn', 'panLeft', 'zoomOut', 'panRight'], fx: ['dust', 'particles', 'light'] },
    ad: { bgs: ['studio', 'office', 'city'], chars: [['host'], ['host'], ['host']], cams: ['zoomIn', 'panRight', 'zoomIn'], fx: ['light', 'particles', 'light'] },
    tutorial: { bgs: ['office', 'studio'], chars: [['host'], ['host']], cams: ['static', 'zoomIn'], fx: ['light', 'light'] },
    dialogue: { bgs: ['studio', 'city', 'office'], chars: [['host', 'guest'], ['host', 'guest'], ['guest', 'host']], cams: ['static', 'zoomIn', 'static'], fx: ['light', 'light', 'light'] }
  };
  const BACKGROUNDS = ['office', 'city', 'studio', 'space', 'nature'];
  const CAMERAS = ['zoomIn', 'zoomOut', 'panLeft', 'panRight', 'static'];
  const CHARACTER_SETS = [['host'], ['guest'], ['narrator'], ['host', 'guest']];

  const QUALITIES = [
    { id: '1080', height: 1920, label: '1080p' },
    { id: '720', height: 1280, label: '720p' }
  ];
  const RATIOS = [
    { id: '9:16', label: '9:16' },
    { id: '16:9', label: '16:9' },
    { id: '1:1', label: '1:1' }
  ];

  const state = {
    lang: 'ar', ratio: '9:16', quality: '1080', presetId: 'tech', type: 'story', captions: true, lipsync: true,
    music: true, volume: 0.7, ttsRate: 1,
    prompt: '', scenes: [], scenesDirty: false
  };

  let playing = false, playRaf = null, playStart = 0;
  let exporting = false, cancelExport = false, lastResult = null, voiceBusy = false;

  const $ = (id) => document.getElementById(id);
  const canvas = $('stage');
  const ctx = canvas.getContext('2d', { alpha: false });

  /* ---------------- text -> scenes ---------------- */
  const AR_STOP = new Set(['في', 'من', 'على', 'عن', 'إلى', 'الى', 'التي', 'الذي', 'هذا', 'هذه', 'هذا', 'كان', 'كانت', 'مع', 'كل', 'بعد', 'قبل', 'حتى', 'لكن', 'أو', 'او', 'ثم', 'هو', 'هي', 'ما', 'لا', 'أن', 'ان', 'إن', 'إذا', 'اذا', 'قد', 'بين', 'عند', 'كما', 'هناك', 'نحن', 'انت', 'أنت', 'كنت', 'يا', 'ده', 'دي', 'عشان', 'لأن', 'لان']);

  function splitSentences(text) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return [];
    let parts = clean.split(/(?<=[.!?؟…])\s+/).map((s) => s.trim()).filter(Boolean);
    if (parts.length < 2) parts = clean.split(/\s*[،,؛;]\s*/).map((s) => s.trim()).filter(Boolean);
    if (parts.length < 2) {
      const words = clean.split(' ');
      if (words.length > 11) {
        parts = [];
        const size = Math.ceil(words.length / Math.ceil(words.length / 9));
        for (let i = 0; i < words.length; i += size) parts.push(words.slice(i, i + size).join(' '));
      } else {
        parts = [clean];
      }
    }
    // merge tiny fragments, cap at 8 scenes
    const merged = [];
    parts.forEach((p) => {
      const last = merged[merged.length - 1];
      if (last && (last + ' ' + p).split(' ').length <= 9) merged[merged.length - 1] = last + ' ' + p;
      else merged.push(p);
    });
    return merged.filter((s) => s.length > 1).slice(0, 8);
  }

  function pickHighlight(sceneText) {
    const words = sceneText.split(/\s+/).map((w) => w.replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean);
    let best = null;
    words.forEach((w) => {
      if (AR_STOP.has(w) || w.length < 5) return;
      if (!best || w.length > best.length) best = w;
    });
    return best;
  }

  function withHighlight(sceneText) {
    const target = pickHighlight(sceneText);
    if (!target) return sceneText;
    const safe = target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp('(^|\\s)(' + safe + ')(?=\\s|$|[.,!؟?؛:])');
    if (!re.test(sceneText)) return sceneText;
    return sceneText.replace(re, '$1*$2*');
  }

  function durationFor(text) {
    const words = text.trim().split(/\s+/).filter(Boolean).length;
    const d = words / 2.6;
    return Math.min(6.5, Math.max(1.8, Math.round(d * 10) / 10));
  }

  function voiceFor(type, i) {
    if (type === 'dialogue') return i % 2 === 0 ? 'man' : 'woman';
    if (type === 'ad') return 'woman';
    if (type === 'tutorial') return 'man';
    return 'narrator';
  }

  function buildScenes(prompt, type) {
    const look = TYPE_LOOK[type] || TYPE_LOOK.story;
    return splitSentences(prompt).map((p, i) => ({
      id: 's' + i + '-' + Math.random().toString(36).slice(2, 6),
      line: p,
      text: p,
      background: look.bgs[i % look.bgs.length],
      characters: look.chars[i % look.chars.length],
      camera: look.cams[i % look.cams.length],
      effect: look.fx[i % look.fx.length],
      voice: voiceFor(type, i),
      duration: durationFor(p)
    }));
  }

  /* ---------------- persistence ---------------- */
  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        lang: state.lang, ratio: state.ratio, quality: state.quality, presetId: state.presetId,
        music: state.music, volume: state.volume, ttsRate: state.ttsRate,
        type: state.type, captions: state.captions, mode: state.mode || '3d', autoFetch: !!state.autoFetch,
        prompt: state.prompt, scenes: state.scenes, scenesDirty: state.scenesDirty
      }));
    } catch (e) { /* ignore */ }
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const d = JSON.parse(raw);
      if (!d) return false;
      Object.assign(state, {
        lang: d.lang || 'ar', ratio: d.ratio || '9:16', quality: d.quality || '720',
        presetId: d.presetId || 'tech', music: d.music !== false,
        volume: typeof d.volume === 'number' ? d.volume : 0.7,
        ttsRate: d.ttsRate || 1, type: d.type || 'story', captions: d.captions !== false,
        prompt: d.prompt || '',
        scenes: Array.isArray(d.scenes) ? d.scenes : [], scenesDirty: !!d.scenesDirty
      });
      return true;
    } catch (e) { return false; }
  }

  /* ---------------- canvas ---------------- */
  function outputDims() {
    const [w, h] = Renderer.dims(state.ratio);
    const q = QUALITIES.find((x) => x.id === state.quality) || QUALITIES[1];
    const scale = q.height / h;
    return [Math.round((w * scale) / 2) * 2, Math.round((h * scale) / 2) * 2];
  }

  function appState() {
    return {
      scenes: state.scenes.map((s) => ({
        line: s.line || s.text || '', text: s.text || s.line || '',
        background: s.background || 'office', characters: s.characters || ['host'],
        camera: s.camera || 'zoomIn', effect: s.effect || 'light',
        voice: s.voice || 'narrator',
        duration: s.duration
      })),
      preset: window.getPreset(state.presetId),
      ratio: state.ratio,
      music: state.music,
      captions: state.captions,
      lipsync: state.lipsync !== false,
      mode: state.mode || '3d',
      engine: state.engine || 'mg',
      template: state.template || ''
    };
  }

  function totalDuration() {
    return state.scenes.reduce((a, s) => a + Math.max(0.8, Number(s.duration) || 3), 0);
  }

  function applyCanvasSize() {
    const [w, h] = outputDims();
    canvas.width = w; canvas.height = h;
    const isWide = window.innerWidth >= 900;
    const maxH = isWide ? window.innerHeight * 0.62 : window.innerHeight * 0.42;
    const maxW = (canvas.parentElement.clientWidth || window.innerWidth) - 8;
    const scale = Math.min(maxW / w, maxH / h);
    canvas.style.width = Math.round(w * scale) + 'px';
    canvas.style.height = Math.round(h * scale) + 'px';
  }

  let studio2Tried = false;
  async function ensureStudio2() {
    if (studio2Tried || !window.Studio2 || !canvas) return;
    studio2Tried = true;
    try {
      const [w, h] = outputDims();
      await window.Studio2.init(canvas, w, h);
      if (window.Studio2.ready) { drawPoster(); }
    } catch (e) {}
  }

  function drawFrame(time) {
    const [w, h] = outputDims();
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    if (state.scenes.length && window.Studio2 && window.Studio2.ready) {
      window.Studio2.resize(w, h);
      if (window.Studio2.draw(time, appState()) && window.Studio2.canvas) {
        ctx.drawImage(window.Studio2.canvas, 0, 0, w, h);
        return;
      }
    }
    if (state.scenes.length && window.Studio) window.Studio.draw(ctx, w, h, time, appState());
    else Renderer.draw(ctx, w, h, time, appState());
  }

  function drawPoster() {
    if (!state.scenes.length) {
      const [w, h] = outputDims();
      Renderer.draw(ctx, w, h, 0, { scenes: [{ text: ' ', duration: 2 }], preset: window.getPreset(state.presetId), ratio: state.ratio, music: false });
      return;
    }
    drawFrame(Math.min(2.2, Math.max(0.6, totalDuration() * 0.35)));
  }

  function refreshScenesFromPrompt() {
    if (state.scenesDirty) return;
    state.scenes = buildScenes(state.prompt, state.type);
    save();
    renderScenes();
    drawPoster();
  }

  /* ---------------- template chips ---------------- */
  function renderPresets() {
    const wrap = $('presets');
    wrap.textContent = '';
    window.PRESETS.forEach((p) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip-preset';
      btn.setAttribute('aria-pressed', String(p.id === state.presetId));
      const dot = document.createElement('span');
      dot.className = 'dot';
      dot.style.background = 'radial-gradient(circle at 30% 30%, ' + p.palette.glow + ', ' + p.palette.bg0 + ')';
      const label = document.createElement('span');
      label.textContent = p.name[window.I18N.lang] || p.name.ar;
      btn.append(dot, label);
      btn.addEventListener('click', () => {
        state.presetId = p.id;
        save();
        renderPresets();
        drawPoster();
        if (document.fonts && document.fonts.load) {
          const fam = p.font.ar.replace(/'/g, '');
          document.fonts.load('600 40px ' + fam).then(() => drawPoster()).catch(() => {});
        }
      });
      wrap.appendChild(btn);
    });
  }

  function renderTypes() {
    const wrap = $('types');
    wrap.textContent = '';
    VIDEO_TYPES.forEach((vt) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip-preset';
      b.setAttribute('aria-pressed', String(vt.id === state.type));
      b.textContent = vt.name[window.I18N.lang] || vt.name.ar;
      b.addEventListener('click', () => {
        state.type = vt.id;
        state.scenesDirty = false;
        state.scenes = buildScenes(state.prompt, state.type);
        save(); renderTypes(); renderScenes(); drawPoster();
      });
      wrap.appendChild(b);
    });
  }

  /* ---------------- advanced controls ---------------- */
  function renderRatios() {
    const wrap = $('ratios'); wrap.textContent = '';
    RATIOS.forEach((r) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'ratio'; b.textContent = r.label;
      b.setAttribute('aria-pressed', String(r.id === state.ratio));
      b.addEventListener('click', () => { state.ratio = r.id; save(); renderRatios(); applyCanvasSize(); drawPoster(); });
      wrap.appendChild(b);
    });
  }

  function renderQuality() {
    const wrap = $('quality'); wrap.textContent = '';
    QUALITIES.forEach((q) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'ratio'; b.textContent = q.label;
      b.setAttribute('aria-pressed', String(q.id === state.quality));
      b.addEventListener('click', () => { state.quality = q.id; save(); renderQuality(); applyCanvasSize(); drawPoster(); });
      wrap.appendChild(b);
    });
  }

  function selectEl(options, value, onChange) {
    const sel = document.createElement('select');
    sel.className = 'mini-select';
    options.forEach(([v, label]) => {
      const o = document.createElement('option');
      o.value = v; o.textContent = label;
      if (v === value) o.selected = true;
      sel.appendChild(o);
    });
    sel.addEventListener('change', () => onChange(sel.value));
    return sel;
  }

  function renderScenes() {
    const wrap = $('scenes');
    wrap.textContent = '';
    if (!state.scenes.length) {
      const p = document.createElement('p');
      p.className = 'hint';
      p.textContent = t('emptyScript');
      wrap.appendChild(p);
      return;
    }
    const bgNames = { office: t('bgOffice'), city: t('bgCity'), studio: t('bgStudio'), space: t('bgSpace'), nature: t('bgNature') };
    const camNames = { zoomIn: t('camZoomIn'), zoomOut: t('camZoomOut'), panLeft: t('camPanLeft'), panRight: t('camPanRight'), static: t('camStatic') };
    const charNames = { host: t('charHost'), guest: t('charGuest'), narrator: t('charNarrator') };

    state.scenes.forEach((scene, i) => {
      const card = document.createElement('div');
      card.className = 'scene';
      const head = document.createElement('div');
      head.className = 'scene-index';
      const label = document.createElement('span');
      label.textContent = t('sceneLabel') + ' ' + (i + 1);
      const del = document.createElement('button');
      del.type = 'button'; del.className = 'icon-btn danger'; del.textContent = '✕';
      del.disabled = state.scenes.length === 1;
      del.addEventListener('click', () => {
        state.scenes.splice(i, 1);
        state.scenesDirty = true;
        save(); renderScenes(); drawPoster();
      });
      head.append(label, del);

      const ta = document.createElement('textarea');
      ta.value = scene.line || scene.text || '';
      ta.rows = 2;
      ta.addEventListener('input', () => {
        scene.line = ta.value; scene.text = ta.value;
        state.scenesDirty = true;
        save(); drawPoster();
      });

      const row = document.createElement('div');
      row.className = 'scene-controls';
      row.append(
        selectEl(BACKGROUNDS.map((b) => [b, bgNames[b] || b]), scene.background || 'office', (v) => {
          scene.background = v; state.scenesDirty = true; save(); drawPoster();
        }),
        selectEl(CHARACTER_SETS.map((c) => [c.join('+'), c.map((x) => charNames[x] || x).join(' + ')]), (scene.characters || ['host']).join('+'), (v) => {
          scene.characters = v.split('+'); state.scenesDirty = true; save(); drawPoster();
        }),
        selectEl(CAMERAS.map((c) => [c, camNames[c] || c]), scene.camera || 'zoomIn', (v) => {
          scene.camera = v; state.scenesDirty = true; save(); drawPoster();
        })
      );

      const vrow = document.createElement('div');
      vrow.className = 'scene-controls';
      vrow.append(
        selectEl(Object.keys(window.AudioEngine ? window.AudioEngine.VOICES : { narrator: 1, man: 1, woman: 1, cartoon: 1 }).map((k) => [k, t('voice_' + k) || k]), scene.voice || 'narrator', (v) => {
          scene.voice = v; save();
        })
      );
      const recBtn = document.createElement('button');
      recBtn.type = 'button'; recBtn.className = 'btn-soft btn-small';
      recBtn.textContent = t('recScene') || 'تسجيل صوت المشهد';
      recBtn.addEventListener('click', async () => {
        if (!window.AudioEngine) return;
        recBtn.disabled = true;
        const orig = recBtn.textContent;
        try {
          await window.AudioEngine.resume();
          await window.AudioEngine.recordScene(i, Math.max(1, Number(scene.duration) || 2), (pr) => {
            recBtn.textContent = Math.round(pr * 100) + '%';
          });
          recBtn.textContent = t('recDone') || 'تم التسجيل';
          setTimeout(() => { recBtn.textContent = orig; }, 1500);
        } catch (e) {
          recBtn.textContent = t('recFailed') || 'تعذر التسجيل';
          setTimeout(() => { recBtn.textContent = orig; }, 2000);
        } finally {
          recBtn.disabled = false;
        }
      });
      const fileInput = document.createElement('input');
      fileInput.type = 'file';
      fileInput.accept = 'audio/*,.mp3,.wav,.m4a,.aac,.ogg';
      fileInput.hidden = true;
      const impBtn = document.createElement('button');
      impBtn.type = 'button'; impBtn.className = 'btn-soft btn-small';
      impBtn.textContent = t('importAudio') || 'استيراد ملف صوتي من الهاتف';
      impBtn.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', async () => {
        const f = fileInput.files && fileInput.files[0];
        if (!f || !window.AudioEngine) return;
        impBtn.disabled = true;
        const orig = impBtn.textContent;
        try {
          await window.AudioEngine.resume();
          const buf = await window.AudioEngine.decodeAudio(await f.arrayBuffer());
          window.AudioEngine.setSceneAudio(i, buf);
          scene.audioName = f.name;
          save();
          impBtn.textContent = '✓ ' + f.name.slice(0, 22);
          toast((t('audioLoaded') || 'تم تحميل الصوت') + ': ' + f.name);
        } catch (e) {
          impBtn.textContent = t('audioFailed') || 'تعذر قراءة الملف';
        } finally {
          impBtn.disabled = false;
          setTimeout(() => { impBtn.textContent = orig; }, 2600);
        }
      });
      const ttsBtn = document.createElement('button');
      ttsBtn.type = 'button'; ttsBtn.className = 'btn-soft btn-small';
      ttsBtn.textContent = t('ttsPreview') || 'سماع الصوت';
      ttsBtn.addEventListener('click', () => {
        const line = scene.line || scene.text || '';
        if (window.AudioEngine && window.AudioEngine.ttsPreview) window.AudioEngine.ttsPreview(line, state.lang, scene.voice || 'narrator');
      });
      vrow.append(recBtn, ttsBtn, impBtn, fileInput);

      const foot = document.createElement('div');
      foot.className = 'scene-foot';
      const range = document.createElement('input');
      range.type = 'range'; range.min = '1'; range.max = '12'; range.step = '0.2'; range.value = String(scene.duration);
      const val = document.createElement('span');
      val.className = 'dur-value';
      val.textContent = Number(scene.duration).toFixed(1) + 's';
      range.addEventListener('input', () => {
        scene.duration = Number(range.value);
        state.scenesDirty = true;
        val.textContent = Number(scene.duration).toFixed(1) + 's';
        save(); drawPoster();
      });
      foot.append(range, val);
      card.append(head, ta, row, vrow, foot);
      wrap.appendChild(card);
    });
  }

  /* ---------------- preview ---------------- */
  function stopPlayback() {
    playing = false;
    if (playRaf) { cancelAnimationFrame(playRaf); playRaf = null; }
    window.AudioEngine.stopMusic();
    $('stageOverlay').classList.remove('hidden');
  }

  async function playPreview() {
    if (playing) { stopPlayback(); drawPoster(); return; }
    if (!state.scenes.length) { toast(t('emptyScript')); return; }
    await window.AudioEngine.resume();
    playing = true;
    $('stageOverlay').classList.add('hidden');
    const tl = Renderer.timeline(state.scenes);
    if (state.music) window.AudioEngine.startMusic(window.getPreset(state.presetId).music, tl.map((s) => s.start));
    const voice = window.AudioEngine.getVoiceBuffer();
    if (voice) window.AudioEngine.playVoiceBuffer(voice);
    const total = totalDuration();
    playStart = performance.now();
    const loop = () => {
      if (!playing) return;
      const time = (performance.now() - playStart) / 1000;
      if (time >= total) { drawFrame(total - 0.02); stopPlayback(); return; }
      drawFrame(time);
      playRaf = requestAnimationFrame(loop);
    };
    playRaf = requestAnimationFrame(loop);
  }

  /* ---------------- export ---------------- */
  function setSheet(mode, data) {
    const sheet = $('exportSheet');
    sheet.hidden = false;
    $('btnCancelExport').hidden = mode !== 'running';
    $('btnShare').hidden = mode !== 'done';
    $('btnCloseSheet').hidden = mode !== 'done' && mode !== 'error';
    if (mode === 'running') {
      $('sheetTitle').textContent = t('exporting');
      $('sheetNote').textContent = t('exportNote');
      $('progressFill').style.width = '0%';
      $('progressText').textContent = '0%';
    } else if (mode === 'done') {
      $('sheetTitle').textContent = t('doneTitle');
      const mb = (data.bytes / (1024 * 1024)).toFixed(1);
      $('sheetNote').textContent = data.label + ' · ' + Math.round(data.duration) + 's · ' + mb + ' MB';
      $('progressFill').style.width = '100%';
      $('progressText').textContent = '100%';
      const shareBtn = $('btnShare');
      if (NATIVE) {
        shareBtn.textContent = '⬇ ' + t('saveNative');
        shareBtn.onclick = () => saveNative(data.blob, data.name);
      } else if (data.canShare) {
        shareBtn.textContent = t('share');
        shareBtn.onclick = async () => { try { await window.Exporter.share(data.blob, data.name, t('appTitle')); } catch (e) {} };
      } else {
        shareBtn.textContent = '⬇ ' + t('save');
        shareBtn.onclick = () => window.Exporter.download(data.blob, data.name);
      }
    } else {
      $('sheetTitle').textContent = (data && data.message) || t('exportFailed');
      $('sheetNote').textContent = '';
    }
  }

  async function saveNative(blob, name) {
    const plugin = nativePlugin('MediaSaver');
    if (!plugin) { window.Exporter.download(blob, name); return; }
    try {
      const base64 = await blobToBase64(blob);
      const res = await plugin.save({ fileName: name, mimeType: blob.type || 'video/mp4', base64, folder: 'Movies/FreeVideoStudio' });
      toast(t('savedTo') + ': ' + ((res && res.path) || 'Movies/FreeVideoStudio/' + name));
    } catch (err) {
      toast(t('exportFailed'));
    }
  }

  async function generate() {
    if (exporting) return;
    if (!String(state.prompt).trim() && !state.scenes.length) { toast(t('emptyScript')); return; }
    if (!state.scenesDirty) refreshScenesFromPrompt();
    if (!state.scenes.length) { toast(t('emptyScript')); return; }
    let gate = { ok: true, trial: false };
    if (window.License) {
      gate = await window.License.canExport(totalDuration());
      if (!gate.ok) {
        window.License.openSheet();
        toast(gate.reason === 'trial-length' ? 'النسخة المجانية حتى 30 ثانية' : 'النسخة المجانية استُخدمت، فعّل الاشتراك');
        return;
      }
    }
    stopPlayback();
    exporting = true;
    cancelExport = false;
    $('btnGenerate').disabled = true;
    $('resultActions').hidden = true;
    setSheet('running');
    applyCanvasSize();
    let wakeLock = null;
    try { if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) {}
    try {
      const [w, h] = outputDims();
      const res = await window.Exporter.exportVideo({
        canvas, state: appState(), W: w, H: h, fps: 30, prefer: 'auto',
        onProgress: (p) => {
          const pct = Math.round(p * 100);
          $('progressFill').style.width = pct + '%';
          $('progressText').textContent = pct + '%';
        },
        shouldCancel: () => cancelExport
      });
      if (res.cancelled) { setSheet('error', { message: t('exportCancelled') }); return; }
      const name = window.Exporter.fileName(res.ext);
      lastResult = res;
      setSheet('done', {
        bytes: res.bytes, duration: res.duration, label: res.label, name, blob: res.blob,
        canShare: await window.Exporter.canShareFiles(res.blob, name)
      });
      if (gate.trial && window.License) await window.License.markTrial();
      $('resultActions').hidden = false;
      const noteEl = $('sheetNote');
      if (noteEl && res.achievedFps) noteEl.textContent += ' · ' + res.achievedFps + ' fps';
      drawPoster();
    } catch (err) {
      setSheet('error', { message: t('exportFailed') + (err && err.message ? ' (' + err.message + ')' : '') });
    } finally {
      exporting = false;
      $('btnGenerate').disabled = false;
      if (wakeLock) { try { await wakeLock.release(); } catch (e) {} }
    }
  }

  /* ---------------- misc UI ---------------- */
  let toastTimer = null;
  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 3600);
  }

  function setupInstall() {
    if (NATIVE) {
      $('btnInstall').hidden = true;
      $('apkLink').hidden = true;
      return;
    }
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      window.__installEvent = e;
      $('btnInstall').hidden = false;
    });
    $('btnInstall').addEventListener('click', async () => {
      const ev = window.__installEvent;
      if (ev) { ev.prompt(); try { await ev.userChoice; } catch (e) {} window.__installEvent = null; $('btnInstall').hidden = true; return; }
      toast(t('installIosHint'));
    });
    const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
    if (!standalone && /iphone|ipad|ipod/i.test(navigator.userAgent)) $('btnInstall').hidden = false;
  }

  function setupSW() {
    if (NATIVE || !('serviceWorker' in navigator)) return;
    if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;
    window.addEventListener('load', () => { navigator.serviceWorker.register('service-worker.js').catch(() => {}); });
  }

  function bind() {
    const prompt = $('prompt');
    prompt.value = state.prompt;
    $('charCount').textContent = String(state.prompt.length);
    let debounce = null;
    prompt.addEventListener('input', () => {
      state.prompt = prompt.value;
      $('charCount').textContent = String(state.prompt.length);
      state.scenesDirty = false;
      save();
      clearTimeout(debounce);
      debounce = setTimeout(() => { refreshScenesFromPrompt(); }, 350);
    });

    $('btnGenerate').addEventListener('click', generate);
    $('btnPlayBig').addEventListener('click', playPreview);
    $('btnAgain').addEventListener('click', () => {
      $('resultActions').hidden = true;
      $('exportSheet').hidden = true;
      prompt.focus();
      prompt.select();
    });
    $('btnSave').addEventListener('click', () => { if (lastResult) setSheet('done', Object.assign({}, lastResult, { name: window.Exporter.fileName(lastResult.ext), canShare: true })); });
    $('btnLang').addEventListener('click', () => {
      state.lang = state.lang === 'ar' ? 'en' : 'ar';
      save();
      window.I18N.set(state.lang);
      $('btnLang').textContent = state.lang === 'ar' ? 'EN' : 'ع';
      renderTypes(); renderPresets(); renderRatios(); renderQuality(); renderScenes(); ensureStudio2(); drawPoster();
    });
    $('btnCancelExport').addEventListener('click', () => { cancelExport = true; });
    $('btnCloseSheet').addEventListener('click', () => { $('exportSheet').hidden = true; });

    $('captionsOn').checked = state.captions;
    $('captionsOn').addEventListener('change', (e) => { state.captions = e.target.checked; save(); drawPoster(); });
    $('musicOn').addEventListener('change', (e) => { state.music = e.target.checked; window.AudioEngine.setMusicOn(state.music); save(); });
    $('volume').addEventListener('input', (e) => { state.volume = Number(e.target.value); window.AudioEngine.setVolume(state.volume); save(); });
    $('ttsRate').addEventListener('input', (e) => { state.ttsRate = Number(e.target.value); save(); });
    $('btnSpeak').addEventListener('click', () => {
      if (!window.AudioEngine.tts.supported) { toast(t('ttsUnsupported')); return; }
      const lang = window.I18N.lang === 'ar' ? 'ar' : 'en';
      if (lang === 'ar' && !window.AudioEngine.tts.pickVoice('ar')) toast(t('noArabicVoice'));
      window.AudioEngine.tts.speak(state.scenes.map((s) => s.text), { rate: state.ttsRate, lang });
    });

    $('btnAddScene').addEventListener('click', () => {
      state.scenes.push({ id: 's' + Date.now(), text: '', duration: 3 });
      state.scenesDirty = true;
      save(); renderScenes();
    });

    $('btnRecVoice').addEventListener('click', async () => {
      if (voiceBusy) return;
      voiceBusy = true;
      $('btnRecVoice').disabled = true;
      try {
        await window.AudioEngine.resume();
        $('voiceState').textContent = t('voiceRecording');
        const total = totalDuration() || 6;
        const wasMusic = state.music;
        window.AudioEngine.setMusicOn(false);
        playPreview();
        await window.AudioEngine.recordVoice(total, (p) => { $('progressFill').style.width = Math.round(p * 100) + '%'; });
        stopPlayback();
        window.AudioEngine.setMusicOn(wasMusic);
        $('voiceState').textContent = t('voiceReady');
        $('btnClearVoice').hidden = false;
      } catch (err) {
        $('voiceState').textContent = t('voiceNone');
        toast(t('micDenied'));
      } finally {
        voiceBusy = false;
        $('btnRecVoice').disabled = false;
      }
    });
    $('btnClearVoice').addEventListener('click', () => {
      window.AudioEngine.clearVoice();
      $('btnClearVoice').hidden = true;
      $('voiceState').textContent = t('voiceNone');
    });

    window.addEventListener('resize', () => { applyCanvasSize(); drawPoster(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && playing) stopPlayback(); });
    window.addEventListener('offline', () => toast(t('offline')));
  }

  function init() {
    load();
    $('musicOn').checked = state.music;
    $('volume').value = String(state.volume);
    $('ttsRate').value = String(state.ttsRate);
    window.AudioEngine.setVolume(state.volume);
    if (!state.scenes.length && state.prompt) state.scenes = buildScenes(state.prompt, state.type);
    window.I18N.set(state.lang);
    $('btnLang').textContent = state.lang === 'ar' ? 'EN' : 'ع';
    bind();
    applyCanvasSize();
    renderTypes(); renderPresets(); renderRatios(); renderQuality(); renderScenes(); ensureStudio2();
    drawPoster();
    setupInstall();
    setupSW();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { applyCanvasSize(); drawPoster(); });
    window.__vfg = { state, drawFrame, drawPoster, generate, buildScenes, appState, totalDuration, splitSentences };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

/* Audio: procedural background music (WebAudio, no files), text-to-speech preview,
   and optional microphone voice-over recorded in the browser. */
(function () {
  let ctx = null;
  let master = null;
  let musicGain = null;
  let musicOn = true;
  let duck = 0;
  let voiceGain = null;
  let dest = null;
  let schedTimer = null;
  let playing = false;
  let nextStepTime = 0;
  let step = 0;
  let mood = 'tech';
  let volume = 0.7;
  let sceneStarts = [];
  let startedAt = 0;
  let recordedBuffer = null;
  let analyser = null;
  let voiceAnalyser = null;
  let levelSmooth = 0;
  let levelPeak = 0;
  let levelLastT = 0;
  const sceneVoices = new Map();
  const sceneAudios = new Map();
  const VOICES = {
    narrator: { detune: -80, type: 'peaking', freq: 1800, q: 1, gain: 1.0, label: 'راوي' },
    man: { detune: -320, type: 'lowpass', freq: 3400, q: 0.7, gain: 1.0, label: 'رجل' },
    woman: { detune: 420, type: 'highpass', freq: 170, q: 0.7, gain: 1.0, label: 'امرأة' },
    cartoon: { detune: 760, type: 'bandpass', freq: 1500, q: 0.9, gain: 1.15, label: 'كرتوني' }
  };

  const MOODS = {
    tech: {
      bpm: 112, chordBars: 1,
      chords: [[45, 52, 57, 60], [43, 50, 55, 59], [41, 48, 53, 57], [43, 50, 55, 58]],
      arp: 'pluck', kick: true, hat: true, pad: false
    },
    motivational: {
      bpm: 84, chordBars: 2,
      chords: [[40, 47, 52, 55], [45, 52, 57, 60], [43, 50, 55, 59], [38, 45, 50, 54]],
      arp: 'slow', kick: true, hat: false, pad: true
    },
    news: {
      bpm: 120, chordBars: 1,
      chords: [[45, 52, 57], [45, 52, 57], [43, 50, 55], [43, 50, 55]],
      arp: 'stab', kick: true, hat: true, pad: false
    },
    commercial: {
      bpm: 126, chordBars: 1,
      chords: [[48, 55, 60, 64], [46, 53, 58, 62], [45, 52, 57, 60], [46, 53, 58, 62]],
      arp: 'bright', kick: true, hat: true, pad: false
    },
    classic: {
      bpm: 72, chordBars: 2,
      chords: [[45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 59], [45, 52, 57, 60]],
      arp: 'harp', kick: false, hat: false, pad: true
    }
  };

  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC({ latencyHint: 'interactive' });
    master = ctx.createGain();
    master.gain.value = volume;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 24;
    comp.ratio.value = 3;
    comp.attack.value = 0.006;
    comp.release.value = 0.25;
    musicGain = ctx.createGain();
    musicGain.gain.value = 0.55;
    voiceGain = ctx.createGain();
    voiceGain.gain.value = 1.0;
    musicGain.connect(comp);
    voiceGain.connect(comp);
    comp.connect(master);
    master.connect(ctx.destination);
    dest = ctx.createMediaStreamDestination();
    master.connect(dest);
    analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.5;
    master.connect(analyser);
    voiceAnalyser = ctx.createAnalyser();
    voiceAnalyser.fftSize = 1024;
    voiceAnalyser.smoothingTimeConstant = 0.35;
    voiceGain.connect(voiceAnalyser);
    return ctx;
  }

  function noiseBuffer(dur) {
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    return buf;
  }

  function tone(freq, at, dur, type, gain, cutoff, attack) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.value = freq;
    let node = o;
    if (cutoff) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = cutoff;
      f.Q.value = 0.7;
      o.connect(f);
      node = f;
    }
    const a = attack == null ? 0.008 : attack;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), at + a);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    node.connect(g);
    g.connect(musicGain);
    o.start(at);
    o.stop(at + dur + 0.02);
  }

  function kick(at, gain) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(140, at);
    o.frequency.exponentialRampToValueAtTime(45, at + 0.16);
    g.gain.setValueAtTime(gain, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.32);
    o.connect(g); g.connect(musicGain);
    o.start(at); o.stop(at + 0.34);
  }

  function hat(at, gain) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(0.06);
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 6500;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(f); f.connect(g); g.connect(musicGain);
    src.start(at);
  }

  function whoosh(at, gain) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(0.5);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(400, at);
    f.frequency.exponentialRampToValueAtTime(3200, at + 0.35);
    f.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
    src.connect(f); f.connect(g); g.connect(musicGain);
    src.start(at);
  }

  function scheduleStep(at) {
    const m = MOODS[mood] || MOODS.tech;
    const stepDur = 60 / m.bpm / 2;
    const bar = Math.floor(step / 8);
    const inBar = step % 8;
    const chord = m.chords[Math.floor(bar / m.chordBars) % m.chords.length];

    if (inBar === 0 && m.kick) kick(at, 0.42);
    if (m.hat && inBar % 2 === 1) hat(at, 0.05);
    if (m.pad && inBar === 0) {
      const dur = stepDur * 8 * m.chordBars;
      chord.forEach((n, i) => tone(mtof(n), at, dur * 0.98, 'sawtooth', 0.035, 1200, dur * 0.35));
    }
    if (m.arp === 'pluck') {
      const n = chord[inBar % chord.length] + (inBar >= 4 ? 12 : 0);
      tone(mtof(n + 12), at, stepDur * 1.5, 'square', 0.045, 2600);
    } else if (m.arp === 'stab') {
      if (inBar % 4 === 0) chord.forEach((n) => tone(mtof(n + 12), at, stepDur * 1.2, 'triangle', 0.035, 3000));
    } else if (m.arp === 'bright') {
      const seq = [0, 2, 1, 3, 2, 1, 3, 0];
      const n = chord[seq[inBar] % chord.length] + 12;
      tone(mtof(n), at, stepDur * 1.1, 'triangle', 0.05, 5200);
    } else if (m.arp === 'harp') {
      if (inBar % 2 === 0) {
        const n = chord[(inBar / 2) % chord.length] + 12;
        tone(mtof(n), at, stepDur * 3.2, 'sine', 0.05, 4000, 0.02);
      }
    } else if (m.arp === 'slow') {
      if (inBar === 0 || inBar === 4) tone(mtof(chord[inBar === 0 ? 0 : 2] + 12), at, stepDur * 3, 'triangle', 0.04, 3200);
    }
    step++;
  }

  function tick() {
    if (!playing) return;
    const lookahead = 0.18;
    while (nextStepTime < ctx.currentTime + lookahead) {
      scheduleStep(nextStepTime);
      nextStepTime += 60 / (MOODS[mood] || MOODS.tech).bpm / 2;
    }
  }

  function startMusic(moodId, sceneStartTimes) {
    ensure();
    if (!ctx) return;
    mood = moodId || 'tech';
    sceneStarts = sceneStartTimes || [];
    step = 0;
    nextStepTime = ctx.currentTime + 0.08;
    startedAt = nextStepTime;
    playing = true;
    if (schedTimer) clearInterval(schedTimer);
    schedTimer = setInterval(tick, 25);
    tick();
    // scene-change whooshes
    sceneStarts.slice(1).forEach((s) => {
      if (s > 0.05) whoosh(startedAt + s - 0.12, 0.07);
    });
  }

  function stopMusic() {
    playing = false;
    if (schedTimer) { clearInterval(schedTimer); schedTimer = null; }
  }

  function playVoiceBuffer(buffer, when, voiceId) {
    if (!buffer || !ctx) return null;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    voiceChain(src, voiceId || 'narrator');
    src.start(when == null ? ctx.currentTime : when);
    return src;
  }

  async function decodeAudio(arrayBuffer) {
    ensure();
    if (!ctx) throw new Error('no-audio-context');
    return await ctx.decodeAudioData(arrayBuffer);
  }

  function setSceneAudio(index, buffer) { sceneAudios.set(index, buffer); }
  function getSceneAudio(index) { return sceneAudios.get(index) || null; }
  function hasSceneAudio(index) { return sceneAudios.has(index); }
  function clearSceneAudio(index) { sceneAudios.delete(index); }

  function playImported(buffer, when) {
    if (!buffer || !ctx) return null;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(voiceGain);
    src.start(when == null ? ctx.currentTime : when);
    return src;
  }

  async function recordScene(index, seconds, onTick) {
    const buf = await recordVoice(seconds, onTick);
    sceneVoices.set(index, buf);
    return buf;
  }

  function getSceneVoice(i) { return sceneVoices.get(i) || null; }
  function hasSceneVoice(i) { return sceneVoices.has(i); }
  function clearSceneVoice(i) { sceneVoices.delete(i); }
  function clearSceneVoices() { sceneVoices.clear(); }

  let rmsBuf = null;
  function rmsOf(an) {
    if (!an) return 0;
    if (!rmsBuf || rmsBuf.length !== an.fftSize) rmsBuf = new Uint8Array(an.fftSize);
    const buf = rmsBuf;
    an.getByteTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) {
      const v = (buf[i] - 128) / 128;
      sum += v * v;
    }
    return Math.sqrt(sum / buf.length);
  }

  /** Live audio level 0..1 driven by the actual signal on the voice bus (mic / TTS), else the full mix. */
  function level() {
    ensure();
    if (!ctx) return 0;
    let raw = rmsOf(voiceAnalyser) * 4.0;
    if (raw < 0.02) raw = rmsOf(analyser) * 1.9;
    const clamped = Math.max(0, Math.min(1, raw));
    // time-based attack (~35ms) and release (~110ms) so the mouth tracks real speech
    const now = ctx.currentTime;
    const dt = Math.min(0.2, Math.max(0.001, now - (levelLastT || now)));
    levelLastT = now;
    const k = clamped > levelSmooth ? 1 - Math.exp(-dt / 0.035) : 1 - Math.exp(-dt / 0.11);
    levelSmooth += (clamped - levelSmooth) * k;
    if (levelSmooth > levelPeak) levelPeak = levelSmooth;
    return Math.max(0, Math.min(1, levelSmooth));
  }

  function voiceChain(src, voiceId, target) {
    const v = VOICES[voiceId] || VOICES.narrator;
    const filter = ctx.createBiquadFilter();
    filter.type = v.type;
    filter.frequency.value = v.freq;
    filter.Q.value = v.q;
    if (v.type === 'peaking') filter.gain.value = 6;
    const g = ctx.createGain();
    g.gain.value = v.gain;
    src.connect(filter);
    filter.connect(g);
    g.connect(target || voiceGain);
    try { src.detune.value = v.detune; } catch (e) {}
    return g;
  }

  async function resume() {
    ensure();
    if (ctx && ctx.state === 'suspended') { try { await ctx.resume(); } catch (e) {} }
    return ctx;
  }

  function stream() {
    ensure();
    return dest ? dest.stream : null;
  }

  function setVolume(v) {
    volume = Math.max(0, Math.min(1, Number(v)));
    if (master) master.gain.value = volume;
  }

  function setMusicOn(on) {
    musicOn = !!on;
    applyMusicGain();
  }

  // ducking: 0 = full music, 1 = music pulled down under the voice
  function setDuck(amount) {
    duck = Math.max(0, Math.min(1, Number(amount) || 0));
    applyMusicGain();
  }

  function applyMusicGain() {
    if (!musicGain) return;
    const target = musicOn ? 0.55 * (1 - 0.62 * duck) : 0.0001;
    try { musicGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08); }
    catch (e) { musicGain.gain.value = target; }
  }

  /* ---------- TTS ---------- */
  const tts = {
    supported: typeof window.speechSynthesis !== 'undefined' && typeof window.SpeechSynthesisUtterance !== 'undefined',
    voices() { try { return window.speechSynthesis.getVoices() || []; } catch (e) { return []; } },
    pickVoice(lang) {
      const list = this.voices();
      const want = (lang || 'ar').slice(0, 2).toLowerCase();
      return list.find((v) => v.lang && v.lang.toLowerCase().indexOf(want) === 0) || null;
    },
    speak(texts, { rate = 1, lang = 'ar', onDone = null } = {}) {
      if (!this.supported) { if (onDone) onDone(false); return false; }
      const synth = window.speechSynthesis;
      synth.cancel();
      const voice = this.pickVoice(lang);
      let i = 0;
      const next = () => {
        if (i >= texts.length) { if (onDone) onDone(true); return; }
        const u = new SpeechSynthesisUtterance(String(texts[i] || '').replace(/\*/g, ''));
        u.rate = rate;
        u.lang = voice ? voice.lang : (lang === 'ar' ? 'ar-EG' : 'en-US');
        if (voice) u.voice = voice;
        u.onend = () => { i++; next(); };
        u.onerror = () => { i++; next(); };
        synth.speak(u);
      };
      next();
      return true;
    },
    stop() { if (this.supported) window.speechSynthesis.cancel(); }
  };

  const TTS_VOICE = {
    narrator: { pitch: 1.0, rate: 1.0 },
    man: { pitch: 0.6, rate: 0.95 },
    woman: { pitch: 1.45, rate: 1.02 },
    cartoon: { pitch: 1.9, rate: 1.12 }
  };

  function ttsPreview(text, lang, voiceId, opts) {
    if (!('speechSynthesis' in window) || !text) return false;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      const v = TTS_VOICE[voiceId] || TTS_VOICE.narrator;
      u.lang = lang === 'en' ? 'en-US' : 'ar-EG';
      u.pitch = (opts && typeof opts.pitch === 'number') ? opts.pitch : v.pitch;
      u.rate = (opts && typeof opts.rate === 'number') ? opts.rate : v.rate;
      window.speechSynthesis.speak(u);
      return true;
    } catch (e) { return false; }
  }

  /* ---------- microphone voice-over ---------- */
  async function recordVoice(seconds, onTick) {
    const streamIn = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const prefer = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', ''];
    let mime = '';
    for (const m of prefer) {
      if (!m || (window.MediaRecorder && MediaRecorder.isTypeSupported(m))) { mime = m; break; }
    }
    const rec = mime ? new MediaRecorder(streamIn, { mimeType: mime }) : new MediaRecorder(streamIn);
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    const done = new Promise((res) => { rec.onstop = res; });
    rec.start(200);
    const t0 = performance.now();
    await new Promise((res) => {
      const id = setInterval(() => {
        const el = (performance.now() - t0) / 1000;
        if (onTick) onTick(Math.min(1, el / seconds), el);
        if (el >= seconds) { clearInterval(id); res(); }
      }, 100);
    });
    rec.stop();
    await done;
    streamIn.getTracks().forEach((t) => t.stop());
    const blob = new Blob(chunks, { type: mime || 'audio/webm' });
    ensure();
    const arr = await blob.arrayBuffer();
    const buf = await ctx.decodeAudioData(arr);
    recordedBuffer = buf;
    return buf;
  }

  function getVoiceBuffer() { return recordedBuffer; }
  function clearVoice() { recordedBuffer = null; }

  window.AudioEngine = {
    ensure, resume, startMusic, stopMusic, setVolume, setMusicOn, setDuck, stream,
    playVoiceBuffer, recordVoice, getVoiceBuffer, clearVoice, tts,
    level, VOICES, voiceChain, recordScene, ttsPreview,
    decodeAudio, setSceneAudio, getSceneAudio, hasSceneAudio, clearSceneAudio, playImported, getSceneVoice, hasSceneVoice, clearSceneVoice, clearSceneVoices,
    get context() { return ctx; },
    get isPlaying() { return playing; }
  };
})();

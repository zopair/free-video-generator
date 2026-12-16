/* audio-engine.js — audio upgrade layer on top of audio.js (Web Audio, zero libraries).
   Adds: five named music beds mapping, automatic music ducking under speech,
   whoosh/pop sound effects, four Arabic TTS styles, and the Android TTS bridge hook.
   audio.js keeps the measured lip-sync analyser and the recording/import paths. */
(function () {
  'use strict';

  // Five music beds the user asked for, mapped onto the procedural moods in audio.js.
  var BEDS = {
    ad: 'commercial',
    calm: 'classic',
    tech: 'tech',
    news: 'news',
    inspirational: 'motivational'
  };

  // Four TTS styles: rate/pitch plus the playback voice chain.
  var STYLES = {
    formal: { label: 'رسمي', rate: 0.95, pitch: 1.00, voice: 'narrator' },
    excited: { label: 'متحمس سريع', rate: 1.18, pitch: 1.10, voice: 'man' },
    deep: { label: 'عميق', rate: 0.88, pitch: 0.74, voice: 'man' },
    youth: { label: 'شبابي', rate: 1.06, pitch: 1.24, voice: 'cartoon' }
  };

  var styleId = 'formal';
  var duckTimer = null;
  var duckNow = 0;
  var lastPop = 0;

  function style() { return STYLES[styleId] || STYLES.formal; }

  function setStyle(id) {
    if (STYLES[id]) styleId = id;
    return styleId;
  }

  function styleParams() {
    var s = style();
    return { rate: s.rate, pitch: s.pitch, voice: s.voice };
  }

  function bedFor(moodOrBed) {
    return BEDS[moodOrBed] || moodOrBed || 'tech';
  }

  /* ---------------- ducking ---------------- */
  // Music drops to ~38% while the voice is loud, and comes back smoothly.
  function startDucking() {
    if (duckTimer) return;
    duckTimer = setInterval(function () {
      var AE = window.AudioEngine;
      if (!AE) return;
      var lv = 0;
      try { lv = AE.level() || 0; } catch (e) { lv = 0; }
      var target = lv > 0.10 ? 1 : 0;
      duckNow += (target - duckNow) * 0.22;
      if (AE.setDuck) { try { AE.setDuck(duckNow); } catch (e) { /* ignore */ } }
    }, 80);
  }

  function stopDucking() {
    if (duckTimer) { clearInterval(duckTimer); duckTimer = null; }
    duckNow = 0;
    if (window.AudioEngine && window.AudioEngine.setDuck) {
      try { window.AudioEngine.setDuck(0); } catch (e) { /* ignore */ }
    }
  }

  /* ---------------- sound effects ---------------- */

  function sfx(name) {
    var AE = window.AudioEngine;
    var ctx = AE && AE.context;
    if (!ctx || ctx.state === 'suspended') return false;
    var t = ctx.currentTime;

    if (name === 'pop') {
      if (t - lastPop < 0.12) return false;
      lastPop = t;
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(520, t);
      o.frequency.exponentialRampToValueAtTime(1180, t + 0.055);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.11, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      o.connect(g); g.connect(ctx.destination);
      o.start(t); o.stop(t + 0.18);
      return true;
    }

    if (name === 'whoosh') {
      var len = Math.floor(ctx.sampleRate * 0.42);
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      var src = ctx.createBufferSource();
      src.buffer = buf;
      var f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(320, t);
      f.frequency.exponentialRampToValueAtTime(3200, t + 0.34);
      f.Q.value = 1.2;
      var g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.0001, t);
      g2.gain.exponentialRampToValueAtTime(0.09, t + 0.10);
      g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.40);
      src.connect(f); f.connect(g2); g2.connect(ctx.destination);
      src.start(t);
      return true;
    }
    return false;
  }

  /* ---------------- Android TTS bridge ---------------- */
  // AndroidTTS.synthesize(text, rate, pitch, style) -> file path of a WAV written
  // with TextToSpeech.synthesizeToFile. When the bridge is missing we fall back to
  // the Web Speech API that audio.js already uses.
  function bridgeAvailable() {
    return !!(window.AndroidTTS && typeof window.AndroidTTS.synthesize === 'function');
  }

  async function speakStyled(text, lang) {
    var AE = window.AudioEngine;
    if (!AE) return null;
    var p = styleParams();
    if (bridgeAvailable()) {
      try {
        var path = window.AndroidTTS.synthesize(String(text || ''), p.rate, p.pitch, styleId);
        if (path) {
          var res = await fetch(path);
          var buf = await AE.decodeAudio(await res.arrayBuffer());
          return { source: 'android', buffer: buf, path: path };
        }
      } catch (e) {
        window.__ttsBridgeErr = String(e && (e.message || e));
      }
    }
    if (AE.tts && AE.tts.supported) {
      AE.tts.speak([String(text || '')], { rate: p.rate, lang: lang || 'ar' });
      return { source: 'webspeech', buffer: null, path: null };
    }
    return null;
  }

  /* ---------------- wiring ---------------- */

  function install() {
    var AE = window.AudioEngine;
    if (!AE || AE.__engine2) return;
    AE.__engine2 = true;

    var originalStart = AE.startMusic;
    AE.startMusic = function (moodId, sceneStartTimes) {
      startDucking();
      return originalStart.call(AE, bedFor(moodId), sceneStartTimes);
    };
    var originalStop = AE.stopMusic;
    AE.stopMusic = function () {
      stopDucking();
      return originalStop.call(AE);
    };

    var originalPreview = AE.ttsPreview;
    AE.ttsPreview = function (text, lang, voiceId) {
      var p = styleParams();
      if (originalPreview) return originalPreview.call(AE, text, lang, p.voice || voiceId, { rate: p.rate, pitch: p.pitch });
      return null;
    };

    AE.sfx = sfx;
    AE.setStyle = setStyle;
    AE.styleParams = styleParams;
    AE.speakStyled = speakStyled;
    AE.BEDS = BEDS;
    AE.STYLES = STYLES;
    AE.bridgeAvailable = bridgeAvailable;
  }

  window.AudioEngineX = {
    install: install,
    sfx: sfx,
    setStyle: setStyle,
    styleParams: styleParams,
    speakStyled: speakStyled,
    bridgeAvailable: bridgeAvailable,
    BEDS: BEDS,
    STYLES: STYLES,
    startDucking: startDucking,
    stopDucking: stopDucking
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install);
  else install();
})();

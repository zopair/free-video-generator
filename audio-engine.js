/* audio-engine.js — audio upgrade layer on top of audio.js (Web Audio, zero libraries).
   Adds: five named music beds, automatic music ducking under speech, whoosh/pop
   effects, four Arabic TTS styles, and the Android TextToSpeech bridge.

   Narration path: AndroidTTS.speak() renders each scene to a WAV on the device and
   hands it back as base64. We decode it into Web Audio, store it as the scene audio
   (so the exported video carries it) and play it through the same analyser that
   drives the lip-sync. If the device has no Arabic voice we say so on screen and
   fall back to the browser voice, then to recording or importing a file. */
(function () {
  'use strict';

  var BEDS = {
    ad: 'commercial',
    calm: 'classic',
    tech: 'tech',
    news: 'news',
    inspirational: 'motivational'
  };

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
  var cbSeq = 0;
  var pending = {};

  function style() { return STYLES[styleId] || STYLES.formal; }
  function setStyle(id) { if (STYLES[id]) styleId = id; return styleId; }
  function styleParams() {
    var s = style();
    return { rate: s.rate, pitch: s.pitch, voice: s.voice };
  }
  function bedFor(moodOrBed) { return BEDS[moodOrBed] || moodOrBed || 'tech'; }

  /* ---------------- on-screen notice ---------------- */

  function notify(msg) {
    var el = document.getElementById('ttsNotice');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ttsNotice';
      el.style.cssText = 'position:fixed;left:12px;right:12px;bottom:14px;z-index:9999;' +
        'background:#1a1206;color:#ffd166;border:1px solid rgba(255,209,102,.45);' +
        'border-radius:12px;padding:10px 14px;font-size:13px;line-height:1.5;' +
        'box-shadow:0 8px 24px rgba(0,0,0,.5);direction:rtl;text-align:right';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.hidden = true; }, 8000);
  }

  /* ---------------- Android TTS bridge ---------------- */

  window.__ttsDone = function (id, status, b64) {
    var resolve = pending[id];
    if (!resolve) return;
    delete pending[id];
    resolve({ status: status, b64: b64 || '' });
  };

  function bridgePresent() {
    return !!(window.AndroidTTS && typeof window.AndroidTTS.speak === 'function');
  }
  function bridgeReady() {
    try { return bridgePresent() && window.AndroidTTS.isReady(); } catch (e) { return false; }
  }
  function bridgeArabic() {
    try { return bridgePresent() && window.AndroidTTS.hasArabic(); } catch (e) { return false; }
  }
  function bridgeInfo() {
    if (!bridgePresent()) return { present: false };
    try {
      return {
        present: true, ready: bridgeReady(), arabic: bridgeArabic(),
        language: window.AndroidTTS.language ? window.AndroidTTS.language() : '',
        engine: window.AndroidTTS.engine ? window.AndroidTTS.engine() : ''
      };
    } catch (e) { return { present: true, ready: false }; }
  }

  function synthViaBridge(text, rate, pitch) {
    return new Promise(function (resolve) {
      var id = 'c' + (++cbSeq) + '_' + Date.now();
      var done = false;
      var finish = function (r) { if (done) return; done = true; clearTimeout(timer); resolve(r); };
      var timer = setTimeout(function () { delete pending[id]; finish({ status: 'timeout', b64: '' }); }, 20000);
      pending[id] = finish;
      try {
        window.AndroidTTS.speak(String(text || ''), rate, pitch, id);
      } catch (e) {
        delete pending[id];
        finish({ status: 'error', b64: '' });
      }
    });
  }

  function base64ToArrayBuffer(b64) {
    var bin = atob(b64);
    var len = bin.length;
    var bytes = new Uint8Array(len);
    for (var i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }

  /* ---------------- narration ---------------- */

  // One scene line -> { source, buffer }. Android first, browser voice second.
  async function speakStyled(text, lang) {
    var AE = window.AudioEngine;
    if (!AE) return null;
    var p = styleParams();

    if (bridgePresent()) {
      if (!bridgeReady()) {
        notify('محرك الصوت على الجهاز لسه بيجهّز. جرّب تاني بعد ثانية.');
      } else if (!bridgeArabic()) {
        notify('جهازك ماعندهوش صوت عربي مثبت. هسجّل بصوت المتصفح لو متاح، أو سجّل صوتك أو استورد ملف من الهاتف.');
      } else {
        var r = await synthViaBridge(text, p.rate, p.pitch);
        if (r.status === 'ok' && r.b64) {
          try {
            var buf = await AE.decodeAudio(base64ToArrayBuffer(r.b64));
            return { source: 'android', buffer: buf };
          } catch (e) {
            window.__ttsDecodeErr = String(e && (e.message || e));
            notify('مقدرتش أقرأ الصوت اللي الجهاز ولّده. هجرّب صوت المتصفح.');
          }
        } else if (r.status === 'no-arabic') {
          notify('جهازك ماعندهوش صوت عربي. سجّل صوتك أو استورد ملف MP3/WAV من الهاتف.');
        } else if (r.status !== 'timeout') {
          notify('توليد الصوت على الجهاز فشل (' + r.status + '). جرّب تسجيل صوتك أو استيراد ملف.');
        }
      }
    }

    if (AE.tts && AE.tts.supported) {
      AE.tts.speak([String(text || '')], { rate: p.rate, lang: lang || 'ar' });
      return { source: 'webspeech', buffer: null };
    }
    notify('مفيش صوت متاح على الجهاز. استخدم "استيراد ملف صوتي" أو سجّل صوتك.');
    return { source: 'none', buffer: null };
  }

  // Renders every scene, stores the audio on the scene so the export carries it,
  // and plays the lines back in order so the lip-sync has something to follow.
  async function narrateScenes(lines, opts) {
    var AE = window.AudioEngine;
    var out = [];
    if (!AE || !lines || !lines.length) return out;
    for (var i = 0; i < lines.length; i++) {
      var r = await speakStyled(lines[i], (opts && opts.lang) || 'ar');
      out.push(r ? r.source : 'none');
      if (r && r.buffer) {
        try { AE.setSceneAudio(i, r.buffer); } catch (e) { /* ignore */ }
      }
    }
    if (opts && opts.play !== false) {
      var ctx = AE.context;
      var t = (ctx ? ctx.currentTime : 0) + 0.1;
      for (var j = 0; j < lines.length; j++) {
        var b = AE.getSceneAudio ? AE.getSceneAudio(j) : null;
        if (b) { AE.playImported(b, t); t += b.duration + 0.08; }
      }
    }
    return out;
  }

  /* ---------------- ducking ---------------- */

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

  /* ---------------- effects ---------------- */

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

    // The app's narration button lands here: real device speech first.
    var originalSpeak = AE.tts && AE.tts.speak;
    if (AE.tts) {
      AE.tts.speak = function (lines, opts) {
        narrateScenes(lines, opts || {}).catch(function (e) {
          window.__ttsPipelineErr = String(e && (e.message || e));
          if (originalSpeak) originalSpeak.call(AE.tts, lines, opts);
        });
        return true;
      };
    }

    AE.sfx = sfx;
    AE.setStyle = setStyle;
    AE.styleParams = styleParams;
    AE.speakStyled = speakStyled;
    AE.narrateScenes = narrateScenes;
    AE.bridgeInfo = bridgeInfo;
    AE.notify = notify;
    AE.BEDS = BEDS;
    AE.STYLES = STYLES;
    AE.bridgeAvailable = bridgePresent;
  }

  window.AudioEngineX = {
    install: install, sfx: sfx, setStyle: setStyle, styleParams: styleParams,
    speakStyled: speakStyled, narrateScenes: narrateScenes, bridgeInfo: bridgeInfo,
    bridgePresent: bridgePresent, BEDS: BEDS, STYLES: STYLES,
    startDucking: startDucking, stopDucking: stopDucking
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install);
  else install();
})();

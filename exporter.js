/* In-browser video export: canvas.captureStream + WebAudio -> MediaRecorder.
   Picks the best container the browser can record (MP4 where supported, WebM otherwise). */
(function () {
  const CANDIDATES = [
    { mime: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4', label: 'MP4' },
    { mime: 'video/mp4;codecs=avc1.640028,mp4a.40.2', ext: 'mp4', label: 'MP4' },
    { mime: 'video/mp4;codecs=avc1', ext: 'mp4', label: 'MP4' },
    { mime: 'video/mp4', ext: 'mp4', label: 'MP4' },
    { mime: 'video/webm;codecs=vp9,opus', ext: 'webm', label: 'WebM' },
    { mime: 'video/webm;codecs=vp8,opus', ext: 'webm', label: 'WebM' },
    { mime: 'video/webm', ext: 'webm', label: 'WebM' }
  ];

  function supported() {
    if (typeof window.MediaRecorder === 'undefined') return [];
    return CANDIDATES.filter((c) => {
      try { return MediaRecorder.isTypeSupported(c.mime); } catch (e) { return false; }
    });
  }

  function pick(prefer) {
    const list = supported();
    if (!list.length) return null;
    if (prefer === 'webm') return list.find((c) => c.ext === 'webm') || list[0];
    if (prefer === 'mp4') return list.find((c) => c.ext === 'mp4') || list[0];
    return list[0];
  }

  function bitrateFor(W, H) {
    const px = W * H;
    if (px >= 1920 * 1080) return 8_000_000;
    if (px >= 1080 * 1080) return 6_000_000;
    return 4_000_000;
  }

  function canvasStream(canvas, fps) {
    if (canvas.captureStream) return canvas.captureStream(fps);
    if (canvas.mozCaptureStream) return canvas.mozCaptureStream(fps);
    return null;
  }

  async function exportVideo(opts) {
    const {
      canvas, state, W, H, fps = 30, prefer = 'auto',
      onProgress = () => {}, shouldCancel = () => false
    } = opts;

    const chosen = pick(prefer);
    if (!chosen) throw new Error('no-supported-recorder');

    await AudioEngine.resume();
    const audioStream = AudioEngine.stream();
    const stream = canvasStream(canvas, fps);
    if (!stream) throw new Error('no-capture-stream');
    if (audioStream) audioStream.getAudioTracks().forEach((t) => stream.addTrack(t));

    const tl = Renderer.timeline(state.scenes);
    const total = tl.length ? tl[tl.length - 1].end : 0;
    if (!isFinite(total) || total <= 0) throw new Error('empty-timeline');
    const options = { mimeType: chosen.mime, videoBitsPerSecond: bitrateFor(W, H) };
    if (chosen.ext === 'webm') options.audioBitsPerSecond = 128_000;

    let rec;
    try {
      rec = new MediaRecorder(stream, options);
    } catch (e) {
      rec = new MediaRecorder(stream);
    }
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    const stopped = new Promise((res) => { rec.onstop = res; });

    const ctx = canvas.getContext('2d');
    Renderer.prepare(ctx, W, H, state);

    let cancelled = false;
    const t0 = performance.now();
    rec.start(250);

    // audio starts with the first frame
    if (state.music) AudioEngine.startMusic(state.preset.music, tl.map((s) => s.start));
    // per-scene voice-over with each scene's own voice filter
    const base = AudioEngine.context.currentTime + 0.05;
    let scheduled = 0;
    if (AudioEngine.getSceneVoice) {
      tl.forEach((seg, i) => {
        const imported = AudioEngine.getSceneAudio ? AudioEngine.getSceneAudio(i) : null;
        if (imported) {
          AudioEngine.playImported(imported, base + seg.start);
          scheduled++;
          return;
        }
        const buf = AudioEngine.getSceneVoice(i);
        if (buf) {
          const sc = (state.scenes && state.scenes[i]) || {};
          AudioEngine.playVoiceBuffer(buf, base + seg.start, sc.voice || 'narrator');
          scheduled++;
        }
      });
    }
    if (!scheduled) {
      const voice = AudioEngine.getVoiceBuffer();
      if (voice) AudioEngine.playVoiceBuffer(voice, base, (state.scenes[0] || {}).voice || 'narrator');
    }

    let drawError = null;
    let frames = 0;
    await new Promise((resolve) => {
      const guard = setTimeout(resolve, (total + 6) * 1000);
      function frame() {
        try {
          const t = (performance.now() - t0) / 1000;
          if (state.scenes && state.scenes.length && window.Studio) window.Studio.draw(ctx, W, H, Math.min(t, total), state);
          else Renderer.draw(ctx, W, H, Math.min(t, total), state);
          frames++;
          onProgress(Math.min(1, t / total), t, total);
          if (shouldCancel()) { cancelled = true; clearTimeout(guard); resolve(); return; }
          if (t >= total) { clearTimeout(guard); resolve(); return; }
          requestAnimationFrame(frame);
        } catch (e) {
          drawError = e;
          clearTimeout(guard);
          resolve();
        }
      }
      requestAnimationFrame(frame);
    });
    if (drawError) {
      AudioEngine.stopMusic();
      if (rec.state !== 'inactive') rec.stop();
      stream.getVideoTracks().forEach((t) => t.stop());
      throw drawError;
    }

    // small tail so the last frame and audio land in the file
    await new Promise((r) => setTimeout(r, 220));
    AudioEngine.stopMusic();
    if (rec.state !== 'inactive') rec.stop();
    await stopped;
    stream.getVideoTracks().forEach((t) => t.stop());

    if (cancelled) return { cancelled: true };
    const blob = new Blob(chunks, { type: chosen.mime });
    return {
      blob, mime: chosen.mime, ext: chosen.ext, label: chosen.label,
      duration: total, bytes: blob.size, cancelled: false,
      frames, achievedFps: Math.round((frames / Math.max(0.001, total)) * 10) / 10, bitrate: options.videoBitsPerSecond || 0
    };
  }

  function fileName(ext) {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return 'video-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()) + '.' + ext;
  }

  function download(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 30000);
    return true;
  }

  async function canShareFiles(blob, name) {
    try {
      if (!navigator.canShare || !navigator.share) return false;
      const file = new File([blob], name, { type: blob.type });
      return navigator.canShare({ files: [file] });
    } catch (e) { return false; }
  }

  async function share(blob, name, title) {
    const file = new File([blob], name, { type: blob.type });
    await navigator.share({ files: [file], title: title || 'video' });
    return true;
  }

  window.Exporter = { supported, pick, exportVideo, download, share, canShareFiles, fileName };
})();

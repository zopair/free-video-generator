/* Offline license + one free trial. No network: device id + HMAC-SHA256 code. */
(function () {
  const SECRET = 'FVG-STUDIO-2026-ALYZOPAIR-HMAC';
  const KEY_LEN = 16;

  async function hmacCode(deviceId) {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', enc.encode(SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode('fvg1|' + deviceId)));
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = '';
    for (let i = 0; i < KEY_LEN; i++) out += alphabet[sig[i] % 32];
    return out.replace(/(.{4})(?=.)/g, '$1-');
  }

  function norm(code) { return String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }

  const state = { deviceId: '', licensed: false, trialUsed: false, ready: false };

  function ls(k, v) {
    try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; }
  }

  async function deviceId() {
    if (state.deviceId) return state.deviceId;
    let id = '';
    try {
      const cap = window.Capacitor;
      if (cap && cap.Plugins && cap.Plugins.DeviceId) {
        const r = await cap.Plugins.DeviceId.get();
        id = (r && r.id) || '';
      }
    } catch (e) {}
    if (!id) {
      id = ls('fvg_web_id');
      if (!id) { id = 'web-' + Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6); ls('fvg_web_id', id); }
    }
    state.deviceId = id;
    return id;
  }

  async function init() {
    const id = await deviceId();
    const saved = ls('fvg_lic');
    state.licensed = !!saved && norm(saved) === norm(await hmacCode(id));
    const localTrial = ls('fvg_trial') === '1';
    let fileTrial = false;
    try {
      const cap = window.Capacitor;
      if (cap && cap.Plugins && cap.Plugins.MediaSaver && cap.Plugins.MediaSaver.readTrial) {
        const r = await cap.Plugins.MediaSaver.readTrial();
        const v = (r && r.value) || '';
        if (v) fileTrial = norm(v) === norm(await hmacCode('trial|' + id));
      }
    } catch (e) {}
    state.trialUsed = localTrial || fileTrial;
    state.ready = true;
    return state;
  }

  async function activate(code) {
    const id = await deviceId();
    const expected = await hmacCode(id);
    if (norm(code) === norm(expected)) {
      ls('fvg_lic', expected);
      state.licensed = true;
      return { ok: true };
    }
    return { ok: false, reason: 'bad-code' };
  }

  async function canExport(seconds) {
    await init();
    if (state.licensed) return { ok: true, trial: false };
    if (state.trialUsed) return { ok: false, reason: 'trial-used' };
    if (seconds > 30.5) return { ok: false, reason: 'trial-length' };
    return { ok: true, trial: true };
  }

  async function markTrial() {
    ls('fvg_trial', '1');
    state.trialUsed = true;
    try {
      const cap = window.Capacitor;
      if (cap && cap.Plugins && cap.Plugins.MediaSaver && cap.Plugins.MediaSaver.saveTrial) {
        await cap.Plugins.MediaSaver.saveTrial({ value: await hmacCode('trial|' + (await deviceId())) });
      }
    } catch (e) {}
  }

  /* ---------------- payment sheet ---------------- */
  const PAY = {
    instapay: [
      ['alyzopairalymisr@instapay', 'https://ipn.eg/S/alyzopairalymisr/instapay/0aiFUT'],
      ['alyzopairalyahly@instapay', 'https://ipn.eg/S/alyzopairalyahly/instapay/0DWvBO'],
      ['alyzopairalycairo@instapay', 'https://ipn.eg/S/alyzopairalycairo/instapay/1Pehg5']
    ],
    instapayPhone: '01278310493',
    orange: ['01213947453', '01212707164'],
    orangeUssd: '*7115#',
    whatsapp: '201278310493'
  };

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  async function openSheet() {
    await init();
    const sheet = document.getElementById('licSheet');
    const dev = document.getElementById('licDevice');
    const msg = document.getElementById('licMsg');
    if (dev) dev.textContent = state.deviceId || '…';
    if (msg) { msg.textContent = state.licensed ? 'النسخة مفعّلة على هذا الجهاز' : (state.trialUsed ? 'تم استخدام النسخة المجانية' : ''); msg.className = 'lic-msg ' + (state.licensed ? 'ok' : ''); }
    const pay = document.getElementById('licPay');
    if (pay && !pay.childElementCount) {
      PAY.instapay.forEach(([alias, link]) => {
        const a = el('a', '', 'InstaPay · ' + alias);
        a.href = link; a.target = '_blank'; a.rel = 'noopener';
        a.appendChild(el('span', '', 'فتح ↗'));
        pay.appendChild(a);
      });
      const ph = el('button', '', 'InstaPay على رقم ' + PAY.instapayPhone);
      ph.type = 'button';
      ph.addEventListener('click', () => copy(PAY.instapayPhone));
      pay.appendChild(ph);
      PAY.orange.forEach((num) => {
        const b = el('button', '', 'Orange Cash · ' + num);
        b.type = 'button';
        b.addEventListener('click', () => copy(num));
        pay.appendChild(b);
      });
      const ussd = el('a', '', 'شحن Orange · ' + PAY.orangeUssd);
      ussd.href = 'tel:' + encodeURIComponent(PAY.orangeUssd);
      pay.appendChild(ussd);
      const wa = el('a', 'wa', 'واتساب لتفعيل الاشتراك');
      const text = 'مرحبا، عايز أشترك في Free Video Studio شهر بـ145 جنيه.\nكود الجهاز: ' + (state.deviceId || '');
      wa.href = 'https://wa.me/' + PAY.whatsapp + '?text=' + encodeURIComponent(text);
      wa.target = '_blank'; wa.rel = 'noopener';
      pay.appendChild(wa);
    }
    if (sheet) sheet.hidden = false;
  }

  function copy(text) {
    const done = () => { const m = document.getElementById('licMsg'); if (m) { m.textContent = 'تم النسخ: ' + text; m.className = 'lic-msg ok'; } };
    try {
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, done);
      else done();
    } catch (e) { done(); }
  }

  function setup() {
    const close = document.getElementById('licClose');
    if (close) close.addEventListener('click', () => { document.getElementById('licSheet').hidden = true; });
    const copyBtn = document.getElementById('licCopy');
    if (copyBtn) copyBtn.addEventListener('click', async () => copy(await deviceId()));
    const go = document.getElementById('licGo');
    if (go) go.addEventListener('click', async () => {
      const input = document.getElementById('licInput');
      const msg = document.getElementById('licMsg');
      const res = await activate(input ? input.value : '');
      if (res.ok) {
        if (msg) { msg.textContent = 'تم التفعيل، شكرا لك'; msg.className = 'lic-msg ok'; }
      } else if (msg) {
        msg.textContent = 'الكود غير صحيح لهذا الجهاز';
        msg.className = 'lic-msg err';
      }
    });
    const btn = document.getElementById('btnLicense');
    if (btn) btn.addEventListener('click', openSheet);
    init();
  }

  window.License = { init, deviceId, activate, canExport, markTrial, openSheet, state, hmacCode };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup);
  else setup();
})();

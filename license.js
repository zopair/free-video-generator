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
  const APK_URL = 'https://github.com/zopair/free-video-generator/releases/latest/download/free-video-generator.apk';
  const PAY = {
    instapay: [
      ['بنك مصر', 'alyzopairalymisr@instapay', 'https://ipn.eg/S/alyzopairalymisr/instapay/0aiFUT'],
      ['البنك الأهلي', 'alyzopairalyahly@instapay', 'https://ipn.eg/S/alyzopairalyahly/instapay/0DWvBO'],
      ['بنك القاهرة', 'alyzopairalycairo@instapay', 'https://ipn.eg/S/alyzopairalycairo/instapay/1Pehg5']
    ],
    instapayPhone: '01278310493',
    orange: ['01213947453', '01212707164'],
    ussd: '*7115#',
    whatsapp: '201278310493'
  };

  function isNative() {
    const cap = window.Capacitor;
    if (!cap) return false;
    try { if (typeof cap.isNativePlatform === 'function') return cap.isNativePlatform(); } catch (e) {}
    return !!(cap.Plugins && cap.Plugins.DeviceId);
  }

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function toast(text) {
    let t = document.getElementById('licToast');
    if (!t) {
      t = el('div', 'lic-toast', text);
      t.id = 'licToast';
      document.body.appendChild(t);
    }
    t.textContent = text;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove('show'), 2200);
  }

  function copyText(text, okMsg) {
    const done = () => toast(okMsg || 'تم النسخ');
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, done);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); } catch (e) {}
        document.body.removeChild(ta);
        done();
      }
    } catch (e) { done(); }
  }

  function buildPay(container) {
    container.textContent = '';

    // InstaPay
    const ipTitle = el('div', 'lic-label', 'إنستاباي (InstaPay)');
    container.appendChild(ipTitle);
    PAY.instapay.forEach(([bank, alias, link]) => {
      const card = el('div', 'pay-card');
      card.appendChild(el('div', 'pay-title', 'InstaPay · ' + bank));
      card.appendChild(el('div', 'pay-sub', alias));
      const row = el('div', 'pay-actions');
      const open = el('a', 'pay-btn primary', 'تحويل مباشر ↗');
      open.href = link; open.target = '_blank'; open.rel = 'noopener';
      const cp = el('button', 'pay-btn', 'نسخ العنوان');
      cp.type = 'button';
      cp.addEventListener('click', () => copyText(alias, 'تم نسخ العنوان'));
      row.append(open, cp);
      card.appendChild(row);
      container.appendChild(card);
    });

    const phoneCard = el('div', 'pay-card');
    phoneCard.appendChild(el('div', 'pay-title', 'إنستاباي على رقم الهاتف'));
    phoneCard.appendChild(el('div', 'pay-sub', PAY.instapayPhone));
    const phoneRow = el('div', 'pay-actions');
    const phoneCopy = el('button', 'pay-btn primary', 'نسخ الرقم');
    phoneCopy.type = 'button';
    phoneCopy.addEventListener('click', () => copyText(PAY.instapayPhone, 'تم نسخ الرقم'));
    phoneRow.appendChild(phoneCopy);
    phoneCard.appendChild(phoneRow);
    container.appendChild(phoneCard);

    // Orange Cash — a separate card per number, each with its own copy + USSD buttons
    container.appendChild(el('div', 'lic-label', 'أورانج كاش (Orange Cash)'));
    PAY.orange.forEach((num, idx) => {
      const card = el('div', 'pay-card');
      card.appendChild(el('div', 'pay-title', 'Orange Cash · الرقم ' + (idx + 1)));
      card.appendChild(el('div', 'pay-sub', num));
      const row = el('div', 'pay-actions');
      const cp = el('button', 'pay-btn', 'نسخ الرقم');
      cp.type = 'button';
      cp.addEventListener('click', () => copyText(num, 'تم نسخ الرقم'));
      const ussd = el('a', 'pay-btn primary', 'تحويل مباشر (tel:' + PAY.ussd + ')');
      ussd.href = 'tel:' + encodeURIComponent(PAY.ussd);
      row.append(cp, ussd);
      card.appendChild(row);
      container.appendChild(card);
    });

    // WhatsApp activation
    const wa = el('a', 'pay-btn wa', 'واتساب لتفعيل الاشتراك');
    const text = 'مرحبا، عايز أشترك في Free Video Studio شهر بـ145 جنيه.\nكود الجهاز: ' + (state.deviceId || '');
    wa.href = 'https://wa.me/' + PAY.whatsapp + '?text=' + encodeURIComponent(text);
    wa.target = '_blank'; wa.rel = 'noopener';
    container.appendChild(wa);
  }

  async function openSheet() {
    await init();
    const sheet = document.getElementById('licSheet');
    const dev = document.getElementById('licDevice');
    const devNote = document.getElementById('licDeviceNote');
    const inputBlock = document.getElementById('licInputBlock');
    const webBlock = document.getElementById('licWebBlock');
    const msg = document.getElementById('licMsg');
    const native = isNative();

    if (dev) dev.textContent = state.deviceId || '…';
    if (native) {
      if (devNote) devNote.textContent = 'هذا هو كود جهازك الدائم — انسخه وأرسله على واتساب بعد التحويل.';
      if (inputBlock) inputBlock.hidden = false;
      if (webBlock) webBlock.hidden = true;
    } else {
      if (devNote) devNote.textContent = '';
      if (inputBlock) inputBlock.hidden = true;
      if (webBlock) webBlock.hidden = false;
    }
    if (msg) {
      msg.textContent = state.licensed ? 'النسخة مفعّلة على هذا الجهاز' : (state.trialUsed ? 'تم استخدام النسخة المجانية' : '');
      msg.className = 'lic-msg ' + (state.licensed ? 'ok' : '');
    }
    const pay = document.getElementById('licPay');
    if (pay) buildPay(pay);
    if (sheet) sheet.hidden = false;
  }

  function setup() {
    const close = document.getElementById('licClose');
    if (close) close.addEventListener('click', () => { document.getElementById('licSheet').hidden = true; });
    const copyBtn = document.getElementById('licCopy');
    if (copyBtn) copyBtn.addEventListener('click', async () => copyText(await deviceId(), 'تم نسخ كود الجهاز'));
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

  window.License = { init, deviceId, activate, canExport, markTrial, openSheet, isNative, state, hmacCode };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup);
  else setup();
})();

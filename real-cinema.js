/* real-cinema.js — realistic scene mode: the user's own photos instead of 3D artwork.
   Photos stay on the device (kept in memory as data URLs), so this mode works fully
   offline. Ken Burns push-in / parallax pan, a warm colour grade and a soft light pass
   run in PixiJS. Floating UI cards (WhatsApp message, star rating, location badge) pop
   above the scene and never cover the caption.
   Automatic image fetching is OFF by default and is the only part that would need a
   network connection; it is not wired in this build. */
(function () {
  'use strict';

  var photos = {};      // scene index -> data URL
  var textures = {};    // scene index -> PIXI.Texture
  var order = [];

  var CARD_KINDS = [
    { id: 'whatsapp', re: /واتس|رسالة|تواصل|whatsapp|message/i, title: 'واتساب', body: 'تم استلام طلبك ✅', tone: 0x25d366 },
    { id: 'rating', re: /تقييم|نجوم|رأي|rating|review|stars/i, title: 'تقييم العملاء', body: '★★★★★  4.9', tone: 0xffd166 },
    { id: 'location', re: /موقع|فرع|عنوان|مكان|location|address|branch/i, title: 'موقعنا', body: 'القاهرة · مدينة نصر', tone: 0x7ee8fa },
    { id: 'price', re: /سعر|خصم|عرض|جنيه|price|offer|discount/i, title: 'عرض خاص', body: 'خصم 30% لفترة محدودة', tone: 0xff8a5c }
  ];

  function setPhoto(index, dataUrl) {
    photos[index] = dataUrl;
    delete textures[index];
    if (order.indexOf(index) === -1) order.push(index);
    order.sort(function (a, b) { return a - b; });
    // decode now so the first frame already has real pixel dimensions
    if (window.PIXI) {
      var img = new Image();
      img.onload = function () {
        try { textures[index] = window.PIXI.Texture.from(img); } catch (e) { /* ignore */ }
      };
      img.src = dataUrl;
    }
  }

  function clearPhoto(index) {
    delete photos[index];
    delete textures[index];
  }

  function has(index) { return !!photos[index]; }
  function count() { return order.filter(function (i) { return !!photos[i]; }).length; }
  function indices() { return order.filter(function (i) { return !!photos[i]; }); }
  function get(index) { return photos[index] || null; }

  // First scene with a photo at or before this index, so a scene never shows a blank frame.
  function photoFor(index) {
    if (photos[index]) return photos[index];
    var best = null;
    for (var i = 0; i < order.length; i++) {
      if (order[i] <= index && photos[order[i]]) best = photos[order[i]];
    }
    if (best) return best;
    for (var j = 0; j < order.length; j++) if (photos[order[j]]) return photos[order[j]];
    return null;
  }

  function textureFor(index, PIXI) {
    if (textures[index]) return textures[index];
    var url = photoFor(index);
    if (!url) return null;
    var t = PIXI.Texture.from(url);
    if (t && t.width > 1 && t.height > 1) { textures[index] = t; return t; }
    return null;
  }

  function cardsFor(text) {
    var out = [];
    for (var i = 0; i < CARD_KINDS.length && out.length < 2; i++) {
      if (CARD_KINDS[i].re.test(text)) out.push(CARD_KINDS[i]);
    }
    return out;
  }

  window.RealCinema = {
    setPhoto: setPhoto,
    clearPhoto: clearPhoto,
    has: has,
    count: count,
    indices: indices,
    get: get,
    photoFor: photoFor,
    textureFor: textureFor,
    cardsFor: cardsFor,
    KINDS: CARD_KINDS,
    // automatic fetching stays off unless the user turns it on and a source is configured
    autoFetch: false
  };
})();

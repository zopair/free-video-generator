/* Five visual presets: dark luxury family, black + champagne gold identity */
(function () {
  const PRESETS = [
    {
      id: 'tech',
      name: { ar: 'تقني', en: 'Tech' },
      desc: { ar: 'شبكة وجسيمات ووهج بارد', en: 'Grid, particles, cool glow' },
      bg: 'grid',
      anim: 'rise',
      music: 'tech',
      speed: 1.0,
      palette: {
        bg0: '#05070c', bg1: '#0d1622', glow: '#d9be8a', glow2: '#79b4ff',
        text: '#f4f6fa', sub: 'rgba(244,246,250,0.72)', line: 'rgba(121,180,255,0.16)'
      },
      font: { ar: "'CairoLocal'", en: "'CairoLocal'", weight: 800 }
    },
    {
      id: 'motivational',
      name: { ar: 'تحفيزي', en: 'Motivational' },
      desc: { ar: 'جمر ذهبي ونص كبير', en: 'Golden embers, big type' },
      bg: 'embers',
      anim: 'pop',
      music: 'motivational',
      speed: 0.85,
      palette: {
        bg0: '#0a0705', bg1: '#1a1109', glow: '#f0c987', glow2: '#ff9b4a',
        text: '#fff8ec', sub: 'rgba(255,248,236,0.74)', line: 'rgba(240,201,135,0.18)'
      },
      font: { ar: "'CairoLocal'", en: "'CairoLocal'", weight: 900 }
    },
    {
      id: 'news',
      name: { ar: 'إخباري', en: 'News' },
      desc: { ar: 'شرائط وأخبار عاجلة', en: 'Bands and ticker' },
      bg: 'bands',
      anim: 'slide',
      music: 'news',
      speed: 1.15,
      palette: {
        bg0: '#07080a', bg1: '#12161c', glow: '#e2c894', glow2: '#e0574f',
        text: '#f6f7f9', sub: 'rgba(246,247,249,0.7)', line: 'rgba(224,87,79,0.22)'
      },
      font: { ar: "'CairoLocal'", en: "'CairoLocal'", weight: 700 }
    },
    {
      id: 'commercial',
      name: { ar: 'تجاري', en: 'Commercial' },
      desc: { ar: 'لمعة شامبانيا وتركيز على المنتج', en: 'Champagne sheen, product focus' },
      bg: 'sheen',
      anim: 'scale',
      music: 'commercial',
      speed: 1.05,
      palette: {
        bg0: '#0b0a08', bg1: '#1d1811', glow: '#f3e3bf', glow2: '#d9be8a',
        text: '#fffaf0', sub: 'rgba(255,250,240,0.75)', line: 'rgba(243,227,191,0.2)'
      },
      font: { ar: "'CairoLocal'", en: "'CairoLocal'", weight: 800 }
    },
    {
      id: 'classic',
      name: { ar: 'كلاسيكي', en: 'Classic' },
      desc: { ar: 'خط أميري وإطار ذهبي هادئ', en: 'Amiri serif, calm gold frame' },
      bg: 'frame',
      anim: 'fade',
      music: 'classic',
      speed: 0.75,
      palette: {
        bg0: '#0a0a0a', bg1: '#141312', glow: '#e8d7b0', glow2: '#b99b64',
        text: '#f7f2e6', sub: 'rgba(247,242,230,0.72)', line: 'rgba(232,215,176,0.2)'
      },
      font: { ar: "'AmiriLocal'", en: "'AmiriLocal'", weight: 400 }
    }
  ];

  window.PRESETS = PRESETS;
  window.getPreset = function (id) {
    return PRESETS.find((p) => p.id === id) || PRESETS[0];
  };
})();

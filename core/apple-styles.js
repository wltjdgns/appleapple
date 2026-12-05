// 내 조합(사과 모양 + 색) 슬롯 3개를 다루는 순수 함수. Firestore users/{uid}.appleStyles 형식.
(function () {
  const HEX = /^#[0-9a-f]{6}$/i;

  function normalizePreset(p) {
    if (!p || typeof p.color !== 'string' || !HEX.test(p.color)) return null;
    return { shape: p.shape === 'realistic' ? 'realistic' : 'round', color: p.color.toLowerCase() };
  }

  function normalize(raw) {
    const src = raw && Array.isArray(raw.slots) ? raw.slots : [];
    const slots = [0, 1, 2].map(i => normalizePreset(src[i]));
    const i = raw ? raw.active : null;
    return { slots, active: Number.isInteger(i) && slots[i] ? i : null };
  }

  function setSlot(styles, i, preset) {
    const next = normalize(styles);
    next.slots[i] = normalizePreset(preset);
    if (next.slots[i]) next.active = i;
    return next;
  }

  function clearSlot(styles, i) {
    const next = normalize(styles);
    next.slots[i] = null;
    if (next.active === i) next.active = null;
    return next;
  }

  function samePreset(a, b) {
    return !!a && !!b && a.shape === b.shape && a.color.toLowerCase() === b.color.toLowerCase();
  }

  // 밝은 사과 색(상대 휘도 0.45 초과)에는 흰 숫자 대신 진한 숫자
  function textOn(hex) {
    if (typeof hex !== 'string' || !HEX.test(hex)) return '#ffffff';
    const lin = [1, 3, 5].map(k => parseInt(hex.slice(k, k + 2), 16) / 255)
      .map(c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
    const lum = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
    return lum > 0.45 ? '#1b2410' : '#ffffff';
  }

  const api = { normalize, setSlot, clearSlot, samePreset, textOn };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.AppleStyles = api;
})();

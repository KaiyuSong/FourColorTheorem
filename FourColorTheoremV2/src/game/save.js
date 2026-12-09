// Versioned localStorage save (plan §5.7). Corrupt or foreign data → defaults, never throws.

export const SAVE_KEY = 'fct2.save';
export const SAVE_VERSION = 1;

export function defaultProgress() {
  return { unlocked: 0, banked: [], bonusGiven: [], best: {} };
}

export function defaultSave() {
  let reduced = false;
  try { reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch { /* ignore */ }
  return { version: SAVE_VERSION, progress: defaultProgress(), settings: { muted: false, reducedMotion: reduced }, seenIntro: false };
}

const isInt = (v) => Number.isInteger(v) && v >= 0;
const MAX_BANKED = 1000; // 5 levels × ~10 pigments; generous cap against bloated / hostile saves
const MAX_LEVELS = 64;

function cleanProgress(p) {
  const out = defaultProgress();
  if (!p || typeof p !== 'object') return out;
  if (isInt(p.unlocked)) out.unlocked = Math.min(p.unlocked, 99);
  if (Array.isArray(p.banked)) out.banked = [...new Set(p.banked.slice(0, MAX_BANKED * 4).filter((s) => typeof s === 'string' && s.length < 64))].slice(0, MAX_BANKED);
  if (Array.isArray(p.bonusGiven)) out.bonusGiven = [...new Set(p.bonusGiven.slice(0, 256).filter((v) => isInt(v) && v < MAX_LEVELS))];
  if (p.best && typeof p.best === 'object') {
    for (const [k, v] of Object.entries(p.best).slice(0, MAX_LEVELS)) {
      if (!/^\d+$/.test(k) || !v || typeof v !== 'object') continue;
      if (isInt(v.frames) && isInt(v.deaths) && isInt(v.coins)) out.best[k] = { frames: v.frames, deaths: v.deaths, coins: v.coins };
    }
  }
  return out;
}

export function loadSave() {
  const d = defaultSave();
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return d;
    const s = JSON.parse(raw);
    if (!s || s.version !== SAVE_VERSION) return d;
    d.progress = cleanProgress(s.progress);
    if (s.settings && typeof s.settings === 'object') {
      d.settings.muted = !!s.settings.muted;
      if (typeof s.settings.reducedMotion === 'boolean') d.settings.reducedMotion = s.settings.reducedMotion;
    }
    d.seenIntro = !!s.seenIntro;
    return d;
  } catch {
    return d;
  }
}

export function writeSave(data) {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify({
      version: SAVE_VERSION,
      progress: cleanProgress(data.progress),
      settings: { muted: !!data.settings.muted, reducedMotion: !!data.settings.reducedMotion },
      seenIntro: !!data.seenIntro,
    }));
    return true;
  } catch {
    return false;
  }
}

// Palette, fonts and color helpers — "the cartographer's notebook" (plan §6.2 / §6.6).

/** @typedef {{main:string, light:string, dark:string}} Tri */

export const PAL = Object.freeze({
  moss:  { main: '#6E9F5B', light: '#B9D4A6', dark: '#4A7339' },
  frost: { main: '#4F86B8', light: '#A9CBE6', dark: '#335C85' },
  wheat: { main: '#E0B13E', light: '#F3D98E', dark: '#A97F1C' },
  ember: { main: '#D2603F', light: '#EFA58C', dark: '#9A3F25' },
  paper: { main: '#F4ECDA', light: '#FBF6EA', dark: '#E6D9BD' },
  neutral: { main: '#8E8A93', light: '#D4D0D6', dark: '#5A5866' }, // finale '#' ground: ink-wash grey
  grid: '#D9CFB8',
  gridMajor: '#CBBFA3',
  ink: '#2B2A33',
  ink2: '#5A5866',
  inkDeep: '#15141A',
  pencil: '#9A9484',
  ice: '#DDEFF7',
  iceHi: '#FFFFFF',
  flameOuter: '#D2603F',
  flameMid: '#F08A3C',
  flameCore: '#FFD56B',
  eraser: { main: '#F2A7B5', light: '#F9D3DA', dark: '#C9788A' },
  sleeve: '#4A6FA5',
  steel: '#8C8F99',
  wood: '#8A6A4A',
  desk: '#2A2520',
  deskEdge: '#1A1714',
});

/** The four region keys, index i ↔ COLOR_KEYS[i+1] ↔ legend char '1'..'4'. */
export const REGION_KEYS = Object.freeze(['moss', 'frost', 'wheat', 'ember']);

export const FONT = Object.freeze({
  brush: '"STKaiti","KaiTi","Kaiti SC","Songti SC","STSong","SimSun",serif',
  ui: '"Segoe UI","PingFang SC","Microsoft YaHei","Noto Sans CJK SC",system-ui,sans-serif',
  mono: 'ui-monospace,"Cascadia Mono",Consolas,monospace',
  en: 'Georgia,"Times New Roman",serif',
});

/** @param {'brush'|'ui'|'mono'|'en'} kind @param {number} size @param {string} [style] e.g. 'bold', 'italic' */
export function font(kind, size, style = '') {
  return `${style ? style + ' ' : ''}${size}px ${FONT[kind]}`;
}

/** Color key of a level def: 'moss'|'frost'|'wheat'|'ember'|'all'. Falls back by index. */
export function levelKey(def, index = 0) {
  const k = def && def.colorKey;
  if (k === 'all' || PAL[k]) return k;
  return index >= 4 ? 'all' : REGION_KEYS[index % 4];
}

/** Tri-color for a key; 'all' maps to the neutral ink wash. */
export function tri(key) {
  if (key === 'all' || !PAL[key] || !PAL[key].main) return PAL.neutral;
  return PAL[key];
}

/** Ground tri-color for a LevelData color index (0 = level color, 1..4 = regions). */
export function groundTri(levelKeyName, colorIdx) {
  if (colorIdx >= 1 && colorIdx <= 4) return PAL[REGION_KEYS[colorIdx - 1]];
  return tri(levelKeyName);
}

/** Region key for a color index, or null for neutral ('#' on the finale). */
export function regionKeyOf(levelKeyName, colorIdx) {
  if (colorIdx >= 1 && colorIdx <= 4) return REGION_KEYS[colorIdx - 1];
  return levelKeyName === 'all' ? null : levelKeyName;
}

const hexCache = new Map();
/** '#RRGGBB' + alpha → 'rgba(...)' */
export function rgba(hex, a) {
  let rgb = hexCache.get(hex);
  if (!rgb) {
    const n = parseInt(hex.slice(1), 16);
    rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    hexCache.set(hex, rgb);
  }
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;
}

/** Linear mix of two hex colors → hex. */
export function mix(a, b, t) {
  const na = parseInt(a.slice(1), 16), nb = parseInt(b.slice(1), 16);
  const ch = (s) => {
    const x = (na >> s) & 255, y = (nb >> s) & 255;
    return Math.round(x + (y - x) * t);
  };
  return '#' + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
}

/** Level-select / ending order of keys per level index. */
export const LEVEL_KEYS = Object.freeze(['moss', 'frost', 'wheat', 'ember', 'all']);

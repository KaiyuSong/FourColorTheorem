import { TILE_KIND as K, WIND_DEFAULTS, FIRE_DEFAULTS } from './constants.js';

export const LEGEND = '.#1234~HDR|cFfSLK>';
const kinds = { '#': K.GROUND, 1: K.GROUND, 2: K.GROUND, 3: K.GROUND, 4: K.GROUND,
  '~': K.ICE, H: K.LADDER, D: K.DOOR, '>': K.FLAG };

/** @param {import('./types.js').LevelDef} def @returns {import('./types.js').LevelData} */
export function parseLevel(def) {
  const { rows } = def;
  const height = rows.length, width = rows[0]?.length;
  if (!width || rows.some(row => row.length !== width)) throw new Error('Expected equally wide level rows');
  const kind = new Uint8Array(width * height), color = new Uint8Array(kind.length);
  const ladderTop = new Uint8Array(kind.length);
  const flags = [], spawns = { robots: [], coins: [], fires: [], doors: [] };
  let start, landing = null, checkpoint = null;
  for (let ty = 0; ty < height; ty++) {
    for (let tx = 0; tx < width; tx++) {
      const ch = rows[ty][tx], index = ty * width + tx;
      if (!LEGEND.includes(ch)) throw new Error('Unknown level tile: ' + ch);
      kind[index] = kinds[ch] ?? K.EMPTY;
      color[index] = Number(ch) || 0;
      ladderTop[index] = Number(ch === 'H' && rows[ty - 1]?.[tx] !== 'H');
      const cell = { tx, ty };
      switch (ch) {
        case 'S':
          if (start) throw new Error('Expected one S tile');
          start = cell;
          break;
        case 'L': landing = cell; break;
        case 'K': checkpoint = cell; break;
        case '>': flags.push(cell); break;
        case 'R': spawns.robots.push(cell); break;
        case 'c': spawns.coins.push(cell); break;
        case 'D': spawns.doors.push(cell); break;
        case 'F': case 'f': spawns.fires.push({ ...cell, group: ch === 'F' ? 'A' : 'B' }); break;
      }
    }
  }
  if (!start) throw new Error('Expected one S tile');
  return {
    def, width, height, kind, color, ladderTop, start, landing, checkpoint, flags, spawns,
    wind: def.mechanics?.includes('wind') ? { ...WIND_DEFAULTS, ...def.wind } : null,
    fire: spawns.fires.length ? { ...FIRE_DEFAULTS, ...def.fire } : null,
  };
}

export function coinId(levelIndex, { tx, ty }) {
  return 'L' + (levelIndex + 1) + ':c' + tx + ',' + ty;
}

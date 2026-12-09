// Static level layer: watercolor ground regions, ice, ruler ladders (plan §6.4).
import { TILE, TILE_KIND } from '../core/index.js';
import { PAL, groundTri, regionKeyOf, rgba, mix, REGION_KEYS, font } from './palette.js';
import { hash, wobblePoly, noise1 } from './ink.js';
import { makeLayer } from './paper.js';

const K = TILE_KIND;

export function isSolidKind(k) { return k === K.GROUND || k === K.ICE; }

/** @param {any} level LevelData */
export function kindAt(level, tx, ty) {
  if (tx < 0 || tx >= level.width || ty < 0 || ty >= level.height) return -1;
  return level.kind[ty * level.width + tx];
}
export function colorAt(level, tx, ty) {
  if (tx < 0 || tx >= level.width || ty < 0 || ty >= level.height) return 0;
  return level.color[ty * level.width + tx];
}

/**
 * Region key at a column, scanning down from (tx,ty) to the first solid tile.
 * Returns null when it hits neutral ground or nothing.
 */
export function regionBelow(level, key, tx, ty) {
  for (let y = Math.max(0, ty); y < level.height; y++) {
    const k = kindAt(level, tx, y);
    if (k === K.GROUND) return regionKeyOf(key, colorAt(level, tx, y));
    if (k === K.ICE) return key === 'all' ? 'frost' : key;
  }
  return null;
}

/** Collect runs of exposed edges so a region reads as one shape, not a grid. */
function edgeRuns(level, test) {
  const runs = [];
  const { width: W, height: H } = level;
  // horizontal: top & bottom
  for (const side of ['top', 'bottom']) {
    for (let ty = 0; ty < H; ty++) {
      let start = -1;
      for (let tx = 0; tx <= W; tx++) {
        const on = tx < W && test(tx, ty, side);
        if (on && start < 0) start = tx;
        if (!on && start >= 0) { runs.push({ side, a: start, b: tx, at: ty }); start = -1; }
      }
    }
  }
  for (const side of ['left', 'right']) {
    for (let tx = 0; tx < W; tx++) {
      let start = -1;
      for (let ty = 0; ty <= H; ty++) {
        const on = ty < H && test(tx, ty, side);
        if (on && start < 0) start = ty;
        if (!on && start >= 0) { runs.push({ side, a: start, b: ty, at: tx }); start = -1; }
      }
    }
  }
  return runs;
}

const D = { top: [0, -1], bottom: [0, 1], left: [-1, 0], right: [1, 0] };

/**
 * Build the static tile layer.
 * @param {any} level LevelData  @param {string} key level color key  @param {boolean} colored
 */
export function buildTileLayer(level, key, colored, pxScale) {
  const pxW = level.width * TILE, pxH = level.height * TILE;
  const L = makeLayer(pxW, pxH, pxScale);
  const g = L.ctx;
  const W = level.width, H = level.height;

  const fillOf = (tx, ty) => {
    const t = groundTri(key, colorAt(level, tx, ty));
    return colored ? t.main : mix(t.light, PAL.paper.main, 0.15);
  };

  // 1. soft shadows under overhangs
  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
    const k = kindAt(level, tx, ty);
    if (!isSolidKind(k)) continue;
    if (ty + 1 < H && !isSolidKind(kindAt(level, tx, ty + 1))) {
      const y = (ty + 1) * TILE;
      const gr = g.createLinearGradient(0, y, 0, y + 10);
      gr.addColorStop(0, 'rgba(43,42,51,0.13)');
      gr.addColorStop(1, 'rgba(43,42,51,0)');
      g.fillStyle = gr;
      g.fillRect(tx * TILE, y, TILE, 10);
    }
  }

  // 2. tile fills
  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
    const k = kindAt(level, tx, ty);
    const x = tx * TILE, y = ty * TILE;
    if (k === K.GROUND) {
      const c = fillOf(tx, ty);
      const t = groundTri(key, colorAt(level, tx, ty));
      g.fillStyle = c;
      g.fillRect(x - 0.25, y - 0.25, TILE + 0.5, TILE + 0.5);
      // pigment unevenness
      for (let i = 0; i < 3; i++) {
        const h1 = hash(tx, ty, i * 7 + 1), h2 = hash(tx, ty, i * 7 + 2), h3 = hash(tx, ty, i * 7 + 3);
        g.fillStyle = rgba(h3 < 0.5 ? t.dark : t.light, colored ? 0.12 : 0.18);
        g.beginPath();
        g.arc(x + 4 + h1 * 24, y + 4 + h2 * 24, 5 + h3 * 9, 0, Math.PI * 2);
        g.fill();
      }
    } else if (k === K.ICE) {
      g.fillStyle = colored ? mix(PAL.ice, PAL.frost.light, 0.35) : PAL.ice;
      g.fillRect(x - 0.25, y - 0.25, TILE + 0.5, TILE + 0.5);
      g.strokeStyle = 'rgba(255,255,255,0.95)';
      g.lineWidth = 2;
      g.beginPath();
      const o = hash(tx, ty, 5) * 8;
      g.moveTo(x + 4 + o, y + 26); g.lineTo(x + 14 + o, y + 8);
      g.moveTo(x + 12 + o, y + 28); g.lineTo(x + 18 + o, y + 17);
      g.stroke();
    }
  }

  // 3. interior hatching (shadow) for ground not on the surface
  g.save();
  g.strokeStyle = rgba(PAL.ink, 0.10);
  g.lineWidth = 1;
  g.beginPath();
  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
    if (kindAt(level, tx, ty) !== K.GROUND) continue;
    if (ty > 0 && !isSolidKind(kindAt(level, tx, ty - 1))) continue;
    if (hash(tx, ty, 99) < 0.35) continue;
    const x = tx * TILE, y = ty * TILE;
    for (let d = 4; d < 64; d += 9) {
      const x0 = x + Math.max(0, d - 32), y0 = y + Math.min(32, d);
      const x1 = x + Math.min(32, d), y1 = y + Math.max(0, d - 32);
      g.moveTo(x0, y0); g.lineTo(x1, y1);
    }
  }
  g.stroke();
  g.restore();

  // 4. surface highlight under exposed tops
  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
    const k = kindAt(level, tx, ty);
    if (!isSolidKind(k)) continue;
    const up = kindAt(level, tx, ty - 1);
    if (ty > 0 && isSolidKind(up)) continue;
    const t = groundTri(key, colorAt(level, tx, ty));
    g.fillStyle = k === K.ICE ? 'rgba(255,255,255,0.8)' : rgba(colored ? t.light : PAL.paper.light, 0.85);
    g.fillRect(tx * TILE, ty * TILE + 2, TILE, 3);
  }

  // 5. ink edges, merged into runs
  const exposed = (tx, ty, side) => {
    const k = kindAt(level, tx, ty);
    if (!isSolidKind(k)) return false;
    const [dx, dy] = D[side];
    const nx = tx + dx, ny = ty + dy;
    if (nx < 0 || nx >= W || ny >= H) return false; // page continues off-map
    if (ny < 0) return false;
    const nk = kindAt(level, nx, ny);
    if (!isSolidKind(nk)) return true;
    // seams between differently colored regions / ice and ground
    if (nk !== k) return side === 'right' || side === 'bottom';
    if (k === K.GROUND && colorAt(level, nx, ny) !== colorAt(level, tx, ty)) return side === 'right' || side === 'bottom';
    return false;
  };
  const runs = edgeRuns(level, exposed);
  for (const r of runs) {
    const seed = r.a * 131 + r.at * 17 + (r.side.length * 1000);
    let pts;
    if (r.side === 'top') pts = [r.a * TILE, r.at * TILE, r.b * TILE, r.at * TILE];
    else if (r.side === 'bottom') pts = [r.a * TILE, (r.at + 1) * TILE, r.b * TILE, (r.at + 1) * TILE];
    else if (r.side === 'left') pts = [r.at * TILE, r.a * TILE, r.at * TILE, r.b * TILE];
    else pts = [(r.at + 1) * TILE, r.a * TILE, (r.at + 1) * TILE, r.b * TILE];
    const firstK = r.side === 'top' || r.side === 'bottom' ? kindAt(level, r.a, r.at) : kindAt(level, r.at, r.a);
    const ice = firstK === K.ICE;
    g.beginPath();
    wobblePoly(g, pts, 0.9, seed, false, 10);
    g.lineWidth = r.side === 'top' ? 2.2 : 1.5;
    g.strokeStyle = ice ? PAL.frost.dark : PAL.ink;
    g.stroke();
    if (r.side === 'top') {
      // a faint second pass, like a re-inked line
      g.beginPath();
      wobblePoly(g, [pts[0] + 1, pts[1] + 0.8, pts[2] - 1, pts[3] + 0.8], 0.7, seed + 5, false, 14);
      g.lineWidth = 0.8;
      g.strokeStyle = rgba(ice ? PAL.frost.dark : PAL.ink, 0.35);
      g.stroke();
    }
  }

  // 6. tufts / frost / stubble on ground tops (static texture)
  for (let ty = 1; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
    const k = kindAt(level, tx, ty);
    if (k !== K.GROUND || kindAt(level, tx, ty - 1) !== K.EMPTY) continue;
    if (hash(tx, ty, 41) > 0.3) continue;
    const x = tx * TILE + 6 + hash(tx, ty, 42) * 20, y = ty * TILE;
    g.strokeStyle = rgba(PAL.ink, 0.55);
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x, y); g.lineTo(x - 2, y - 4);
    g.moveTo(x + 2, y); g.lineTo(x + 2.5, y - 5);
    g.moveTo(x + 4, y); g.lineTo(x + 6, y - 3.5);
    g.stroke();
  }

  // 7. ruler ladders
  for (let tx = 0; tx < W; tx++) {
    let ty = 0;
    while (ty < H) {
      if (kindAt(level, tx, ty) !== K.LADDER) { ty++; continue; }
      const top = ty;
      while (ty < H && kindAt(level, tx, ty) === K.LADDER) ty++;
      drawRuler(g, tx, top, ty, level.ladderTop && level.ladderTop[top * W + tx] === 1);
    }
  }
  return L;
}

function drawRuler(g, tx, top, bot, hasTop) {
  const x0 = tx * TILE + 7, x1 = tx * TILE + 25;
  const y0 = top * TILE, y1 = bot * TILE;
  g.save();
  g.fillStyle = 'rgba(240,227,192,0.75)';
  g.fillRect(x0, y0, x1 - x0, y1 - y0);
  g.lineCap = 'round';
  // rungs: 4 ticks per tile, alternating long / short like a scale bar
  for (let y = y0 + 4, i = 0; y < y1; y += 8, i++) {
    const long = i % 2 === 0;
    g.beginPath();
    if (long) wobblePoly(g, [x0, y, x1, y], 0.5, tx * 97 + i, false, 20);
    else { g.moveTo(x0, y); g.lineTo(x0 + 8, y); }
    g.lineWidth = long ? 1.8 : 1.1;
    g.strokeStyle = PAL.ink;
    g.stroke();
  }
  // rails
  g.beginPath(); wobblePoly(g, [x0, y0, x0, y1], 0.7, tx * 13 + top, false, 12);
  g.lineWidth = 2; g.strokeStyle = PAL.ink; g.stroke();
  g.beginPath(); wobblePoly(g, [x1, y0, x1, y1], 0.7, tx * 17 + top, false, 12);
  g.stroke();
  // numbers on even tiles
  g.fillStyle = PAL.ink2;
  g.font = font('mono', 7);
  g.textAlign = 'right';
  for (let ty = top; ty < bot; ty++) {
    if ((ty - top) % 2 === 0) g.fillText(String(ty - top), x1 - 2, ty * TILE + 15);
  }
  if (hasTop) {
    // standable ladder top: a crisp ledge line + small ▲
    g.beginPath(); g.moveTo(x0 - 3, y0); g.lineTo(x1 + 3, y0);
    g.lineWidth = 2.2; g.strokeStyle = PAL.ink; g.stroke();
    g.beginPath(); g.moveTo(x1 + 4, y0 - 2); g.lineTo(x1 + 7, y0 - 7); g.lineTo(x1 + 10, y0 - 2); g.closePath();
    g.fillStyle = PAL.ink; g.fill();
  }
  g.restore();
}

/** Seeded dynamic decorations (paper pennants, wheat ears). */
export function buildDecor(level, key) {
  const out = [];
  const mech = (level.def && level.def.mechanics) || [];
  const windy = mech.includes('wind') || !!level.wind;
  const W = level.width, H = level.height;
  for (let ty = 2; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
    if (kindAt(level, tx, ty) !== K.GROUND) continue;
    if (kindAt(level, tx, ty - 1) !== K.EMPTY) continue;
    const h = hash(tx, ty, 777);
    if (windy && h < 0.16) {
      out.push({ kind: 'pennant', x: tx * TILE + 6 + hash(tx, ty, 778) * 20, y: ty * TILE, seed: tx * 31 + ty,
        color: REGION_KEYS[Math.floor(hash(tx, ty, 779) * 4)] });
    } else if (windy && h < 0.34) {
      out.push({ kind: 'wheat', x: tx * TILE + 4 + hash(tx, ty, 780) * 24, y: ty * TILE, seed: tx * 7 + ty });
    } else if (!windy && key === 'moss' && h < 0.08) {
      out.push({ kind: 'sprout', x: tx * TILE + 8 + hash(tx, ty, 781) * 16, y: ty * TILE, seed: tx + ty });
    }
  }
  return out;
}

export { noise1 };

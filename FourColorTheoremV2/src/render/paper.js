// Paper, grid and parallax backdrops (plan §6.3). Static layers are pre-rendered
// at the current backing resolution and rebuilt on resize.
import { PAL, tri, rgba, font } from './palette.js';
import { rng, wobblePoly, washBlob, blobPath, noise1, strSeed } from './ink.js';

export const VIEW_W = 960, VIEW_H = 640;

/** Offscreen layer drawn in logical px at backing resolution `pxScale`. */
export function makeLayer(w, h, pxScale) {
  const c = document.createElement('canvas');
  const s = Math.max(0.5, Math.min(pxScale, 2.25)); // cap memory on very high-DPR screens
  c.width = Math.max(1, Math.ceil(w * s));
  c.height = Math.max(1, Math.ceil(h * s));
  const ctx = c.getContext('2d');
  ctx.setTransform(s, 0, 0, s, 0, 0);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  return { canvas: c, ctx, w, h, scale: s };
}

/** 256×256 grain tile (device pixels are fine: it's noise). */
let grainTile = null;
function getGrain() {
  if (grainTile) return grainTile;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const img = g.createImageData(256, 256);
  const r = rng(1234);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = r();
    const dark = v < 0.5;
    img.data[i] = dark ? 60 : 255;
    img.data[i + 1] = dark ? 52 : 250;
    img.data[i + 2] = dark ? 40 : 238;
    img.data[i + 3] = Math.floor(Math.pow(r(), 2.2) * 255);
  }
  g.putImageData(img, 0, 0);
  grainTile = c;
  return c;
}

/** Full-viewport paper sheet: base color, blotchy tone, grain, fibers, vignette. */
export function buildPaper(pxScale, seed = 7) {
  const L = makeLayer(VIEW_W, VIEW_H, pxScale);
  const g = L.ctx;
  g.fillStyle = PAL.paper.main;
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  const r = rng(seed);
  // soft tonal blotches (aged paper)
  for (let i = 0; i < 14; i++) {
    const x = r() * VIEW_W, y = r() * VIEW_H, rad = 80 + r() * 220;
    const grad = g.createRadialGradient(x, y, 0, x, y, rad);
    const light = r() < 0.55;
    grad.addColorStop(0, rgba(light ? PAL.paper.light : PAL.paper.dark, 0.35));
    grad.addColorStop(1, rgba(light ? PAL.paper.light : PAL.paper.dark, 0));
    g.fillStyle = grad;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // grain
  g.save();
  g.globalAlpha = 0.06 * 2.2;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = g.createPattern(getGrain(), 'repeat');
  g.fillRect(0, 0, L.canvas.width, L.canvas.height);
  g.restore();
  // fibers
  g.save();
  g.lineWidth = 0.6;
  for (let i = 0; i < 260; i++) {
    const x = r() * VIEW_W, y = r() * VIEW_H, a = r() * Math.PI, len = 3 + r() * 9;
    g.strokeStyle = rgba(r() < 0.5 ? '#8A7B5E' : '#FFFFFF', 0.12 + r() * 0.12);
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a) * len * 0.5 + (r() - 0.5) * 2, y + Math.sin(a) * len * 0.5 + (r() - 0.5) * 2,
      x + Math.cos(a) * len, y + Math.sin(a) * len);
    g.stroke();
  }
  g.restore();
  // vignette
  const v = g.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.45, VIEW_W / 2, VIEW_H / 2, VIEW_W * 0.72);
  v.addColorStop(0, 'rgba(120,96,60,0)');
  v.addColorStop(1, 'rgba(120,96,60,0.20)');
  g.fillStyle = v;
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  return L;
}

/** Grid at 1× parallax (aligned to tiles). Drawn live: ~60 lines. */
export function drawGrid(ctx, camX, alpha = 1) {
  ctx.save();
  ctx.lineWidth = 1;
  const off = -(camX % 32);
  ctx.globalAlpha = 0.55 * alpha;
  ctx.strokeStyle = PAL.grid;
  ctx.beginPath();
  for (let x = off; x <= VIEW_W; x += 32) { ctx.moveTo(Math.round(x) + 0.5, 0); ctx.lineTo(Math.round(x) + 0.5, VIEW_H); }
  for (let y = 0; y <= VIEW_H; y += 32) { ctx.moveTo(0, y + 0.5); ctx.lineTo(VIEW_W, y + 0.5); }
  ctx.stroke();
  ctx.globalAlpha = 0.8 * alpha;
  ctx.strokeStyle = PAL.gridMajor;
  ctx.beginPath();
  const off5 = -(camX % 160);
  for (let x = off5; x <= VIEW_W; x += 160) { ctx.moveTo(Math.round(x) + 0.5, 0); ctx.lineTo(Math.round(x) + 0.5, VIEW_H); }
  for (let y = 0; y <= VIEW_H; y += 160) { ctx.moveTo(0, y + 0.5); ctx.lineTo(VIEW_W, y + 0.5); }
  ctx.stroke();
  // red margin line like a real notebook page
  ctx.globalAlpha = 0.35 * alpha;
  ctx.strokeStyle = '#C96B6B';
  const mx = 44 - camX;
  if (mx > -4 && mx < VIEW_W) {
    ctx.beginPath(); ctx.moveTo(mx, 0); ctx.lineTo(mx, VIEW_H); ctx.stroke();
  }
  ctx.restore();
}

const THEMES = {
  moss: { glyph: 'tree', names: ['青苔原', 'Mossland', '北坡', '旧牧道'] },
  frost: { glyph: 'wave', names: ['霜湖', 'Frostmere', '冰隙', '镜湾'] },
  wheat: { glyph: 'wheat', names: ['风麦田', 'Windfield', '谷仓', '东风口'] },
  ember: { glyph: 'volcano', names: ['赤陶岭', 'Ember Reach', '窑口', '灰脊'] },
  all: { glyph: 'mixed', names: ['边界之心', 'The Seams', '四界碑', '缝线'] },
};

function glyph(g, kind, x, y, s, r) {
  g.beginPath();
  if (kind === 'mixed') kind = ['tree', 'wave', 'wheat', 'volcano'][Math.floor(r() * 4)];
  if (kind === 'tree') {
    for (let i = 0; i < 3; i++) {
      const tx = x + i * s * 0.9, ts = s * (0.7 + r() * 0.5);
      g.moveTo(tx, y); g.lineTo(tx, y - ts * 0.35);
      g.moveTo(tx - ts * 0.35, y - ts * 0.3); g.lineTo(tx, y - ts); g.lineTo(tx + ts * 0.35, y - ts * 0.3); g.closePath();
    }
  } else if (kind === 'wave') {
    for (let k = 0; k < 3; k++) {
      const yy = y - k * s * 0.35;
      g.moveTo(x, yy);
      for (let i = 1; i <= 4; i++) g.quadraticCurveTo(x + (i - 0.5) * s * 0.5, yy - s * 0.18 * (i % 2 ? 1 : -1), x + i * s * 0.5, yy);
    }
  } else if (kind === 'wheat') {
    for (let i = 0; i < 3; i++) {
      const tx = x + i * s * 0.5;
      g.moveTo(tx, y); g.quadraticCurveTo(tx + s * 0.1, y - s * 0.6, tx + s * 0.05, y - s * 1.1);
      for (let k = 0; k < 4; k++) {
        const yy = y - s * 0.55 - k * s * 0.14;
        g.moveTo(tx + s * 0.07, yy); g.lineTo(tx - s * 0.12, yy - s * 0.12);
        g.moveTo(tx + s * 0.07, yy); g.lineTo(tx + s * 0.24, yy - s * 0.12);
      }
    }
  } else {
    g.moveTo(x - s, y); g.lineTo(x - s * 0.2, y - s * 0.9); g.lineTo(x + s * 0.2, y - s * 0.9); g.lineTo(x + s, y);
    g.moveTo(x - s * 0.1, y - s * 1.0); g.quadraticCurveTo(x - s * 0.3, y - s * 1.4, x, y - s * 1.6);
  }
  g.stroke();
}

function compassRose(g, x, y, s) {
  g.beginPath(); g.arc(x, y, s, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(x, y, s * 0.82, 0, Math.PI * 2); g.stroke();
  g.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 - Math.PI / 2;
    const b = a + Math.PI / 4;
    g.moveTo(x + Math.cos(a) * s * 1.25, y + Math.sin(a) * s * 1.25);
    g.lineTo(x + Math.cos(b) * s * 0.22, y + Math.sin(b) * s * 0.22);
    g.lineTo(x, y);
    g.closePath();
  }
  g.stroke();
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    g.beginPath();
    g.moveTo(x + Math.cos(a) * s * 0.82, y + Math.sin(a) * s * 0.82);
    g.lineTo(x + Math.cos(a) * s * (i % 3 ? 0.9 : 1), y + Math.sin(a) * s * (i % 3 ? 0.9 : 1));
    g.stroke();
  }
  g.font = font('en', s * 0.4, 'italic');
  g.textAlign = 'center';
  g.fillText('N', x, y - s * 1.35);
}

/** 0.3× parallax pencil survey doodles. Returns a layer; blit with x = -camX*0.3. */
export function buildDoodles(key, levelPxW, pxScale, seed = 3) {
  const w = Math.ceil(VIEW_W + Math.max(0, levelPxW - VIEW_W) * 0.3) + 4;
  const L = makeLayer(w, VIEW_H, Math.min(pxScale, 1.5));
  const g = L.ctx;
  const theme = THEMES[key] || THEMES.moss;
  const r = rng(seed + strSeed(key));
  g.strokeStyle = PAL.pencil;
  g.fillStyle = PAL.pencil;
  g.globalAlpha = 0.2;
  g.lineWidth = 1;
  // contour lines
  for (let c = 0; c < 4; c++) {
    const cx = r() * w, cy = 120 + r() * 400, base = 60 + r() * 60;
    for (let k = 0; k < 5; k++) {
      g.beginPath();
      const rad = base + k * 22;
      for (let i = 0; i <= 48; i++) {
        const a = (i / 48) * Math.PI * 2;
        const q = 1 + 0.25 * noise1(i * 0.35 + c * 5, seed + k);
        const x = cx + Math.cos(a) * rad * q * 1.6, y = cy + Math.sin(a) * rad * q * 0.7;
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.closePath();
      g.setLineDash(k % 2 ? [4, 5] : []);
      g.stroke();
    }
  }
  g.setLineDash([]);
  // longitude ticks along the top and bottom
  g.beginPath();
  for (let x = 0; x < w; x += 16) {
    const big = (x / 16) % 5 === 0;
    g.moveTo(x, 46); g.lineTo(x, 46 + (big ? 8 : 4));
    g.moveTo(x, VIEW_H - 6); g.lineTo(x, VIEW_H - 6 - (big ? 8 : 4));
  }
  g.stroke();
  g.font = font('en', 9, 'italic');
  for (let x = 0, i = 0; x < w; x += 160, i++) g.fillText(`${i * 5}°`, x + 2, 64);
  // compass rose
  compassRose(g, 140 + r() * 120, 470 + r() * 60, 34);
  // theme glyph clusters
  g.lineWidth = 1.1;
  for (let i = 0; i < Math.ceil(w / 140); i++) {
    glyph(g, theme.glyph, i * 140 + r() * 70, 150 + r() * 380, 14 + r() * 10, r);
  }
  // handwritten place names
  g.globalAlpha = 0.16;
  for (let i = 0; i < Math.ceil(w / 360); i++) {
    const n = theme.names[i % theme.names.length];
    g.font = /[A-Za-z]/.test(n) ? font('en', 22, 'italic') : font('brush', 30);
    g.save();
    g.translate(80 + i * 360 + r() * 120, 110 + r() * 420);
    g.rotate((r() - 0.5) * 0.25);
    g.fillText(n, 0, 0);
    g.restore();
  }
  return L;
}

/** 0.6× parallax watercolor cloud washes in the level color. */
export function buildWashes(key, levelPxW, pxScale, seed = 11) {
  const w = Math.ceil(VIEW_W + Math.max(0, levelPxW - VIEW_W) * 0.6) + 4;
  const L = makeLayer(w, VIEW_H, Math.min(pxScale, 1.25));
  const g = L.ctx;
  const r = rng(seed + strSeed(key));
  const keys = key === 'all' ? ['moss', 'frost', 'wheat', 'ember'] : [key];
  const n = Math.ceil(w / 260);
  for (let i = 0; i < n; i++) {
    const t = tri(keys[i % keys.length]);
    const x = i * 260 + r() * 160, y = 140 + r() * 380, rad = 70 + r() * 90;
    washBlob(g, x, y, rad, t.light, t.main, 0.22, Math.floor(r() * 1e6), 0.28);
  }
  return L;
}

/** Desk letterbox around the page (device-space fill, called before page transform). */
export function drawDesk(ctx, cw, ch) {
  ctx.fillStyle = PAL.desk;
  ctx.fillRect(0, 0, cw, ch);
  const g = ctx.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.3, cw / 2, ch / 2, Math.max(cw, ch) * 0.75);
  g.addColorStop(0, 'rgba(26,23,20,0)');
  g.addColorStop(1, PAL.deskEdge);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, cw, ch);
}

/** Torn-paper bottom edge path between x0..x1 at y (used by HUD strip). */
export function tornEdge(ctx, x0, x1, y, seed = 5, amp = 3) {
  for (let x = x1; x >= x0; x -= 6) {
    ctx.lineTo(x, y + (noise1(x * 0.21, seed) * 0.6 + noise1(x * 0.9, seed + 1) * 0.4) * amp);
  }
}

export { blobPath, wobblePoly };

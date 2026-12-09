// Hand-drawn ink primitives: seeded jitter so static lines never flicker (plan §6.1).

/** Integer hash → [0,1). Deterministic, render-only. */
export function hash(a, b = 0, c = 0) {
  let h = (a | 0) * 374761393 + (b | 0) * 668265263 + (c | 0) * 2147483647;
  h = (h ^ (h >>> 13)) * 1274126177;
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

/** String → 32-bit seed. */
export function strSeed(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** mulberry32 — render-side PRNG (the core never sees it). */
export function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth 1-D value noise in [-1,1]. */
export function noise1(x, seed = 0) {
  const i = Math.floor(x), f = x - i;
  const u = f * f * (3 - 2 * f);
  const a = hash(i, seed) * 2 - 1, b = hash(i + 1, seed) * 2 - 1;
  return a + (b - a) * u;
}

/**
 * Append a wobbly polyline through `pts` to the current path.
 * Segments are subdivided every ~`step` px and displaced along their normal.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number[]} pts flat [x0,y0,x1,y1,...]
 */
export function wobblePoly(ctx, pts, amp = 1.2, seed = 1, closed = false, step = 9, move = true) {
  const n = pts.length / 2;
  const segs = closed ? n : n - 1;
  let k = 0;
  for (let s = 0; s < segs; s++) {
    const x0 = pts[s * 2], y0 = pts[s * 2 + 1];
    const j = (s + 1) % n;
    const x1 = pts[j * 2], y1 = pts[j * 2 + 1];
    const dx = x1 - x0, dy = y1 - y0;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const parts = Math.max(1, Math.round(len / step));
    for (let p = 0; p <= parts; p++) {
      if (p === 0 && s > 0) continue;
      const t = p / parts;
      // keep segment endpoints nearly fixed so corners stay crisp-ish
      const w = Math.sin(Math.PI * t);
      const d = (noise1(k * 0.9 + s * 7.3, seed) * amp) * (0.35 + 0.65 * w);
      const x = x0 + dx * t + nx * d, y = y0 + dy * t + ny * d;
      if (p === 0 && s === 0 && move) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      k++;
    }
  }
  if (closed) ctx.closePath();
}

/** Stroke a single wobbly ink line. */
export function inkLine(ctx, x0, y0, x1, y1, w = 1.5, color = '#2B2A33', amp = 0.9, seed = 1) {
  ctx.beginPath();
  wobblePoly(ctx, [x0, y0, x1, y1], amp, seed);
  ctx.lineWidth = w;
  ctx.strokeStyle = color;
  ctx.stroke();
}

/** Irregular blob path (watercolor puddle / region). */
export function blobPath(ctx, cx, cy, r, seed = 1, irregular = 0.18, n = 28, rx = 1, ry = 1) {
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const q = 1 + irregular * (noise1(i * 0.7, seed) * 0.7 + noise1(i * 2.3, seed + 9) * 0.3);
    const x = cx + Math.cos(a) * r * q * rx, y = cy + Math.sin(a) * r * q * ry;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/** Watercolor puddle: soft fill + darker "dried edge" ring. */
export function washBlob(ctx, cx, cy, r, color, edge, alpha = 0.25, seed = 1, irregular = 0.2) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath(); blobPath(ctx, cx, cy, r, seed, irregular); ctx.fill();
  ctx.globalAlpha = alpha * 0.6;
  ctx.beginPath(); blobPath(ctx, cx + r * 0.08, cy - r * 0.05, r * 0.72, seed + 3, irregular); ctx.fill();
  ctx.globalAlpha = alpha * 1.3;
  ctx.strokeStyle = edge;
  ctx.lineWidth = Math.max(1, r * 0.03);
  ctx.beginPath(); blobPath(ctx, cx, cy, r, seed, irregular); ctx.stroke();
  ctx.restore();
}

/** Four-point sparkle star. */
export function starPath(ctx, x, y, r, inner = 0.28) {
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + r * inner, y - r * inner, x + r, y);
  ctx.quadraticCurveTo(x + r * inner, y + r * inner, x, y + r);
  ctx.quadraticCurveTo(x - r * inner, y + r * inner, x - r, y);
  ctx.quadraticCurveTo(x - r * inner, y - r * inner, x, y - r);
  ctx.closePath();
}

/** Pencil hatching inside the current clip: 45° strokes. */
export function hatch(ctx, x, y, w, h, gap = 7, color = '#9A9484', lw = 1, alpha = 0.6, seed = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.beginPath();
  let i = 0;
  for (let d = -h; d < w; d += gap) {
    const j = (hash(i++, seed) - 0.5) * 2;
    ctx.moveTo(x + d + j, y + h);
    ctx.lineTo(x + d + h + j, y);
  }
  ctx.stroke();
  ctx.restore();
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
export const easeIn = (t) => Math.pow(clamp(t, 0, 1), 3);
export const easeInOut = (t) => { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };

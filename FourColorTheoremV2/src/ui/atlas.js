// The atlas page: four mutually adjacent regions (outer ring of three + one in the center).
// Every region shares a border with each of the other three — the smallest map that needs four colors.
import { PAL, tri, rgba, font, REGION_KEYS } from '../render/palette.js';
import { noise1, hatch, clamp, easeOut, rng } from '../render/ink.js';

const TAU = Math.PI * 2;

/** Region order = level index: 0 moss (upper-left), 1 frost (upper-right), 2 wheat (bottom), 3 ember (center). */
export const ATLAS_KEYS = REGION_KEYS;

/**
 * Build geometry for an atlas centered at (cx,cy) with outer radius R.
 * Returns region polygons (flat point arrays), label anchors and the seam junction for the finale.
 */
export function buildAtlas(cx, cy, R, seed = 5) {
  const r0 = R * 0.42;
  const angs = [-90, 30, 150].map((d) => (d * Math.PI) / 180);
  const V = angs.map((a) => [cx + Math.cos(a) * r0, cy + Math.sin(a) * r0]);
  const amp = R * 0.035;

  // outer coastline arcs between ray angles
  const arc = (a0, a1, s) => {
    const pts = [];
    const n = 36;
    for (let i = 0; i <= n; i++) {
      const a = a0 + (a1 - a0) * (i / n);
      const q = 1 + (noise1(a * 5, s) * 0.05 + noise1(a * 13, s + 3) * 0.02) * (i === 0 || i === n ? 0 : 1);
      pts.push([cx + Math.cos(a) * R * q, cy + Math.sin(a) * R * q]);
    }
    return pts;
  };
  // wobbly line between two points (shared border)
  const border = (A, B, s, bulge = 0) => {
    const pts = [];
    const n = 18;
    const dx = B[0] - A[0], dy = B[1] - A[1];
    const len = Math.hypot(dx, dy);
    const nx = -dy / len, ny = dx / len;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const w = Math.sin(Math.PI * t);
      const d = (noise1(t * 6, s) * amp + bulge * len * 0.12) * w;
      pts.push([A[0] + dx * t + nx * d, A[1] + dy * t + ny * d]);
    }
    return pts;
  };
  const rayEnd = (a) => [cx + Math.cos(a) * R, cy + Math.sin(a) * R];
  const rays = angs.map((a, i) => border(V[i], rayEnd(a), seed + 10 + i));
  // center triangle edges (bulging outward)
  const edges = [0, 1, 2].map((i) => border(V[i], V[(i + 1) % 3], seed + 20 + i, -1));
  const arcs = [0, 1, 2].map((i) => {
    const a0 = angs[i], a1 = i === 2 ? angs[0] + TAU : angs[i + 1];
    return arc(a0, a1, seed + 30 + i);
  });
  const rev = (p) => p.slice().reverse();
  const flat = (...parts) => { const out = []; for (const p of parts) for (const q of p) out.push(q[0], q[1]); return out; };

  // sector i lies between ray i and ray i+1
  // sector 0: -90..30 (upper right), sector 1: 30..150 (bottom), sector 2: 150..270 (upper left)
  const sector = (i) => flat(rays[i], arcs[i], rev(rays[(i + 1) % 3]), rev(edges[i]));
  const center = flat(edges[0], edges[1], edges[2]);
  const polys = [sector(2), sector(0), sector(1), center]; // moss, frost, wheat, ember
  const lab = (a, rr) => [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr];
  const labels = [lab((210 * Math.PI) / 180, R * 0.68), lab((-30 * Math.PI) / 180, R * 0.68), lab(Math.PI / 2, R * 0.7), [cx, cy + r0 * 0.12]];
  return { cx, cy, R, polys, labels, junction: V[0], borders: [...rays, ...edges], coast: arcs };
}

export function polyPath(ctx, pts) {
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
}

function bounds(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < pts.length; i += 2) {
    x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]);
    y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]);
  }
  return [x0, y0, x1 - x0, y1 - y0];
}

/**
 * Draw one region.
 * @param {number} fill 0 = pencil hatch only, 1 = fully colored; in between = watercolor flood from anchor
 */
export function drawRegion(ctx, atlas, i, fill, o = {}) {
  const pts = atlas.polys[i];
  const key = ATLAS_KEYS[i];
  const t = tri(key);
  const [bx, by, bw, bh] = bounds(pts);
  ctx.save();
  ctx.beginPath(); polyPath(ctx, pts); ctx.clip();
  // pencil hatching (uncolored)
  if (fill < 1) {
    ctx.fillStyle = rgba(PAL.paper.light, 0.5);
    ctx.fillRect(bx, by, bw, bh);
    hatch(ctx, bx - 4, by - 4, bw + 8, bh + 8, 7, PAL.pencil, 0.9, o.dim ? 0.35 : 0.55, i + 1);
  }
  if (fill > 0) {
    const [ax, ay] = atlas.labels[i];
    const maxR = Math.hypot(bw, bh) * 1.1;
    const rr = fill >= 1 ? maxR * 2 : easeOut(fill) * maxR;
    ctx.save();
    ctx.beginPath();
    for (let k = 0; k <= 60; k++) {
      const a = (k / 60) * TAU;
      const q = 1 + 0.1 * noise1(a * 3 + i, 9) + 0.04 * noise1(a * 9, 4);
      const x = ax + Math.cos(a) * rr * q, y = ay + Math.sin(a) * rr * q;
      if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = o.desat ? rgba(t.light, 0.6) : t.main;
    ctx.fillRect(bx, by, bw, bh);
    // pigment blooms
    const r = rng(77 + i);
    ctx.globalCompositeOperation = 'multiply';
    for (let k = 0; k < 9; k++) {
      ctx.fillStyle = rgba(r() < 0.5 ? t.dark : t.light, 0.18);
      ctx.beginPath();
      ctx.arc(bx + r() * bw, by + r() * bh, 10 + r() * Math.min(bw, bh) * 0.3, 0, TAU);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    // wet edge of the advancing flood
    if (fill < 1) {
      ctx.strokeStyle = rgba(t.dark, 0.5);
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    ctx.restore();
  }
  // dried pigment rim inside the border
  if (fill >= 1) {
    ctx.strokeStyle = rgba(t.dark, 0.45);
    ctx.lineWidth = 6;
    ctx.beginPath(); polyPath(ctx, pts); ctx.stroke();
  }
  ctx.restore();
  // border
  ctx.save();
  ctx.beginPath(); polyPath(ctx, pts);
  ctx.strokeStyle = o.selected ? PAL.inkDeep : (fill > 0 ? PAL.ink : PAL.ink2);
  ctx.lineWidth = o.selected ? 3.4 : 1.8;
  ctx.stroke();
  ctx.restore();
}

/** Region label (brush name). */
export function drawRegionLabel(ctx, atlas, i, name, sub, o = {}) {
  const [x, y] = atlas.labels[i];
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = font('brush', o.size || 22);
  ctx.lineWidth = 4;
  ctx.strokeStyle = rgba(PAL.paper.light, 0.85);
  ctx.strokeText(name, x, y);
  ctx.fillStyle = PAL.ink;
  ctx.fillText(name, x, y);
  if (sub) {
    ctx.font = font('en', 11, 'italic');
    ctx.lineWidth = 3;
    ctx.strokeText(sub, x, y + 15);
    ctx.fillStyle = PAL.ink2;
    ctx.fillText(sub, x, y + 15);
  }
  ctx.restore();
}

/** Seam junction survey marker (the finale). */
export function drawJunction(ctx, atlas, t, on, selected) {
  const [x, y] = atlas.junction;
  ctx.save();
  ctx.translate(x, y);
  if (selected) {
    ctx.strokeStyle = rgba(PAL.ink, 0.35);
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.arc(0, 0, 22 + Math.sin(t * 4) * 2, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
  }
  // pole
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -34); ctx.stroke();
  // four-stripe pennant
  ctx.save();
  ctx.beginPath();
  const wv = Math.sin(t * 3) * 1.5;
  ctx.moveTo(0, -34); ctx.quadraticCurveTo(10, -33 + wv, 20, -27 + wv); ctx.quadraticCurveTo(10, -20 - wv, 0, -21); ctx.closePath();
  ctx.clip();
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = on ? PAL[ATLAS_KEYS[i]].main : PAL.paper.dark;
    ctx.fillRect(i * 5, -40, 5.2, 24);
  }
  ctx.restore();
  ctx.beginPath(); ctx.moveTo(0, -34); ctx.quadraticCurveTo(10, -33 + wv, 20, -27 + wv); ctx.quadraticCurveTo(10, -20 - wv, 0, -21);
  ctx.lineWidth = 1.3; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, 4, 0, TAU); ctx.fillStyle = on ? PAL.ink : PAL.paper.light; ctx.fill(); ctx.stroke();
  ctx.restore();
}

/** Coastline decoration (ocean ripples outside the circle). */
export function drawCoast(ctx, atlas, alpha = 0.4) {
  ctx.save();
  ctx.strokeStyle = rgba(PAL.frost.main, alpha);
  ctx.lineWidth = 1;
  for (let k = 1; k <= 3; k++) {
    ctx.beginPath();
    for (let i = 0; i <= 90; i++) {
      const a = (i / 90) * TAU;
      const rr = atlas.R + 8 * k + noise1(a * 6 + k, 3) * 3;
      const x = atlas.cx + Math.cos(a) * rr, y = atlas.cy + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.setLineDash(k === 3 ? [2, 6] : k === 2 ? [6, 5] : []);
    ctx.globalAlpha = 1 - k * 0.25;
    ctx.stroke();
  }
  ctx.restore();
}

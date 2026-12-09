// Shared UI drawing: notes, menus, stamps, ink titles, key hints.
import { PAL, font, rgba, tri } from '../render/palette.js';
import { wobblePoly, noise1, clamp, easeOut, hash } from '../render/ink.js';
import { tornEdge } from '../render/paper.js';

export const W = 960, H = 640;

/** Draw text with common options. */
export function text(ctx, s, x, y, o = {}) {
  ctx.save();
  ctx.font = o.font || font('ui', 16);
  ctx.fillStyle = o.color || PAL.ink;
  ctx.textAlign = o.align || 'left';
  ctx.textBaseline = o.baseline || 'alphabetic';
  if (o.alpha !== undefined) ctx.globalAlpha *= o.alpha;
  if (o.shadow) { ctx.shadowColor = o.shadow; ctx.shadowBlur = 0; ctx.shadowOffsetY = 1; }
  ctx.fillText(s, x, y, o.maxWidth);
  ctx.restore();
}

/** Wrap text to lines that fit maxWidth (CJK-aware: breaks anywhere for CJK, on spaces otherwise). */
export function wrap(ctx, s, maxWidth) {
  const out = [];
  for (const para of String(s).split('\n')) {
    let line = '';
    const tokens = para.match(/[　-鿿＀-￯]|[^\s　-鿿＀-￯]+\s*|\s+/g) || [''];
    for (const tk of tokens) {
      const test = line + tk;
      if (ctx.measureText(test).width > maxWidth && line) {
        out.push(line.trimEnd());
        line = tk.trimStart();
      } else line = test;
    }
    out.push(line.trimEnd());
  }
  return out;
}

/** Pinned paper note (slightly rotated, drop shadow, pin). Leaves ctx transformed? No — self-contained. */
export function note(ctx, x, y, w, h, o = {}) {
  const rot = o.rot ?? -0.012;
  const seed = o.seed ?? 3;
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(rot);
  ctx.translate(-w / 2, -h / 2);
  // shadow
  ctx.fillStyle = 'rgba(30,24,18,0.22)';
  ctx.beginPath();
  ctx.moveTo(6, 8); ctx.lineTo(w + 6, 6); ctx.lineTo(w + 4, h + 9); ctx.lineTo(4, h + 7); ctx.closePath();
  ctx.fill();
  // sheet
  ctx.fillStyle = o.color || PAL.paper.light;
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(w, 0); ctx.lineTo(w, h);
  if (o.torn !== false) tornEdge(ctx, 0, w, h, seed, 3); else ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = rgba(PAL.ink, 0.25);
  ctx.lineWidth = 1;
  ctx.stroke();
  // faint ruled lines
  if (o.ruled !== false) {
    ctx.strokeStyle = rgba(PAL.frost.main, 0.12);
    ctx.beginPath();
    for (let ly = 38; ly < h - 8; ly += 24) { ctx.moveTo(10, ly); ctx.lineTo(w - 10, ly); }
    ctx.stroke();
  }
  // pin
  if (o.pin !== false) {
    const px = w / 2, py = 10;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(px + 3, py + 4, 5, 3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = o.pinColor || PAL.ember.main;
    ctx.beginPath(); ctx.arc(px, py, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath(); ctx.arc(px - 1.8, py - 1.8, 1.6, 0, Math.PI * 2); ctx.fill();
  }
  if (o.draw) o.draw(ctx, w, h);
  ctx.restore();
}

/** Brush underline (selection marker). */
export function brushUnderline(ctx, x, y, w, color = PAL.ink, seed = 1, alpha = 1) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineWidth = 3;
  ctx.beginPath();
  wobblePoly(ctx, [x, y, x + w, y - 1.5], 1.2, seed, false, 12);
  ctx.stroke();
  ctx.lineWidth = 1.2;
  ctx.globalAlpha *= 0.5;
  ctx.beginPath();
  wobblePoly(ctx, [x + 6, y + 3, x + w * 0.8, y + 2.5], 1, seed + 2, false, 14);
  ctx.stroke();
  ctx.restore();
}

/** Small nib-shaped pointer. */
export function nibPointer(ctx, x, y, t = 0) {
  ctx.save();
  ctx.translate(x + Math.sin(t * 5) * 2, y);
  ctx.rotate(Math.PI / 2);
  ctx.beginPath();
  ctx.moveTo(-4, 1); ctx.quadraticCurveTo(-4.3, -5, 0, -11); ctx.quadraticCurveTo(4.3, -5, 4, 1); ctx.closePath();
  ctx.fillStyle = PAL.steel; ctx.fill();
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.3; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(0, -3); ctx.lineWidth = 0.9; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -3, 1.1, 0, Math.PI * 2); ctx.fillStyle = PAL.ink; ctx.fill();
  ctx.restore();
}

/**
 * Vertical menu. items: [{label, sub?, disabled?}]. Returns hit rects.
 * @returns {{x:number,y:number,w:number,h:number,i:number}[]}
 */
export function menu(ctx, items, x, y, sel, t, o = {}) {
  const gap = o.gap ?? 46;
  const size = o.size ?? 26;
  const rects = [];
  items.forEach((it, i) => {
    const yy = y + i * gap;
    ctx.save();
    ctx.font = font('brush', size);
    ctx.textAlign = o.align || 'center';
    const wdt = ctx.measureText(it.label).width;
    const left = (o.align || 'center') === 'center' ? x - wdt / 2 : x;
    ctx.globalAlpha *= it.disabled ? 0.35 : 1;
    ctx.fillStyle = PAL.ink;
    ctx.fillText(it.label, x, yy);
    if (it.sub) {
      ctx.font = font('en', 12, 'italic');
      ctx.fillStyle = PAL.ink2;
      ctx.fillText(it.sub, x, yy + 16);
    }
    ctx.restore();
    if (i === sel && !it.disabled) {
      brushUnderline(ctx, left - 6, yy + (it.sub ? 22 : 8), wdt + 12, o.accent || PAL.ink, i * 7 + 1, 0.85);
      nibPointer(ctx, left - 26, yy - size * 0.35, t);
    }
    rects.push({ x: left - 30, y: yy - size, w: wdt + 60, h: gap - 4, i });
  });
  return rects;
}

/** Menu state with wrap-around that skips disabled items. */
export function createMenuState(getItems) {
  const m = {
    sel: 0,
    rects: [],
    items: () => getItems(),
    move(d) {
      const it = getItems();
      for (let n = 0; n < it.length; n++) {
        m.sel = (m.sel + d + it.length) % it.length;
        if (!it[m.sel].disabled) break;
      }
    },
    fix() { const it = getItems(); if (it[m.sel] && it[m.sel].disabled) m.move(1); },
    hit(x, y) {
      for (const r of m.rects) if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r.i;
      return -1;
    },
  };
  return m;
}

/** Rubber stamp (round seal) with text; `on` false → faint pencil outline. */
export function stamp(ctx, x, y, label, color, on, t = 1, rot = -0.15) {
  ctx.save();
  ctx.translate(x, y);
  const s = on ? 1 + (1 - easeOut(t)) * 0.8 : 1;
  ctx.scale(s, s);
  ctx.rotate(rot);
  ctx.globalAlpha = on ? clamp(t * 2, 0, 1) * 0.92 : 0.28;
  const c = on ? color : PAL.pencil;
  ctx.strokeStyle = c;
  ctx.lineWidth = on ? 2.6 : 1.2;
  if (!on) ctx.setLineDash([3, 3]);
  ctx.beginPath();
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const r = 30 + noise1(i * 0.8, label.length) * 1.2;
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r); else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.stroke();
  ctx.lineWidth = on ? 1.2 : 0.8;
  ctx.beginPath(); ctx.arc(0, 0, 25, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = c;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (label.length >= 4) {
    const half = Math.ceil(label.length / 2);
    ctx.font = font('brush', 15, 'bold');
    ctx.fillText(label.slice(0, half), 0, -8, 40);
    ctx.fillText(label.slice(half), 0, 9, 40);
  } else {
    ctx.font = font('brush', 17, 'bold');
    ctx.fillText(label, 0, 1, 42);
  }
  if (on) {
    // ink speckle to sell the stamp
    for (let i = 0; i < 8; i++) {
      ctx.globalAlpha = 0.5;
      ctx.fillRect(Math.cos(i * 2.3) * (18 + hash(i, label.length) * 12), Math.sin(i * 2.3) * (18 + hash(i, 9) * 12), 1.2, 1.2);
    }
  }
  ctx.restore();
}

/** Ink calligraphy reveal: draws text revealed left→right with a soft brush head. */
export function inkReveal(ctx, s, x, y, size, progress, o = {}) {
  ctx.save();
  ctx.font = o.font || font('brush', size);
  ctx.textAlign = 'left';
  const w = ctx.measureText(s).width;
  const left = o.align === 'center' ? x - w / 2 : x;
  const p = clamp(progress, 0, 1);
  ctx.beginPath();
  // ragged reveal edge
  const edge = left + w * p;
  ctx.moveTo(left - 10, y - size * 1.2);
  for (let i = 0; i <= 10; i++) {
    const yy = y - size * 1.2 + (i / 10) * size * 1.6;
    ctx.lineTo(edge + noise1(i * 0.9 + p * 8, 4) * 6, yy);
  }
  ctx.lineTo(left - 10, y + size * 0.4);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = o.color || PAL.ink;
  if (o.outline) {
    ctx.lineWidth = o.outline;
    ctx.strokeStyle = o.outlineColor || PAL.paper.light;
    ctx.strokeText(s, left, y);
  }
  ctx.fillText(s, left, y);
  ctx.restore();
  return w;
}

/** Key-cap hint like  [Enter] 继续 */
export function keyHint(ctx, keys, label, x, y, o = {}) {
  ctx.save();
  ctx.font = font('ui', 12, 'bold');
  ctx.textBaseline = 'middle';
  let cx = x;
  if (o.align === 'center' || o.align === 'right') {
    let total = 0;
    for (const k of keys) total += ctx.measureText(k).width + 14 + 4;
    ctx.font = font('ui', 13);
    total += ctx.measureText(label).width + 4;
    cx = o.align === 'center' ? x - total / 2 : x - total;
    ctx.font = font('ui', 12, 'bold');
  }
  if (o.bg) {
    let total = 0;
    for (const k of keys) total += ctx.measureText(k).width + 18;
    ctx.save(); ctx.font = font('ui', 13); total += ctx.measureText(label).width + 8; ctx.restore();
    ctx.fillStyle = rgba(PAL.paper.light, 0.92);
    ctx.strokeStyle = rgba(PAL.ink, 0.2);
    ctx.beginPath(); ctx.rect(cx - 8, y - 15, total + 14, 30); ctx.fill(); ctx.stroke();
  }
  ctx.globalAlpha = o.alpha ?? 0.8;
  for (const k of keys) {
    const w = ctx.measureText(k).width + 14;
    ctx.strokeStyle = PAL.ink2; ctx.lineWidth = 1.2;
    ctx.fillStyle = PAL.paper.light;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(cx, y - 10, w, 20, 4) : ctx.rect(cx, y - 10, w, 20);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = PAL.ink;
    ctx.fillText(k, cx + 7, y + 0.5);
    cx += w + 4;
  }
  ctx.font = font('ui', 13);
  ctx.fillStyle = PAL.ink2;
  ctx.fillText(label, cx + 2, y + 0.5);
  ctx.restore();
}

/** mm:ss.s from frames */
export function fmtTime(frames) {
  const s = Math.max(0, frames) / 60;
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  return `${String(m).padStart(2, '0')}:${r.toFixed(1).padStart(4, '0')}`;
}

/** Translucent paper veil over the scene (for overlays). */
export function veil(ctx, a = 0.55) {
  ctx.fillStyle = rgba(PAL.paper.main, a);
  ctx.fillRect(0, 0, W, H);
}

/** Four color blots (title / ending decoration). */
export function colorBlot(ctx, x, y, r, key, t, seed) {
  const c = tri(key);
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  for (let k = 0; k < 3; k++) {
    ctx.globalAlpha = 0.22 - k * 0.05;
    ctx.fillStyle = k === 1 ? c.light : c.main;
    ctx.beginPath();
    const rr = r * (1 - k * 0.22) * (1 + 0.03 * Math.sin(t * 0.8 + seed + k));
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const q = 1 + 0.16 * noise1(a * 2 + seed + k * 3, seed) + 0.05 * noise1(a * 7 + t * 0.3, seed + 1);
      const px = x + Math.cos(a) * rr * q, py = y + Math.sin(a) * rr * q;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    if (k === 0) { ctx.globalAlpha = 0.25; ctx.strokeStyle = c.dark; ctx.lineWidth = 2; ctx.stroke(); }
  }
  ctx.restore();
}

/** Horizontal menu centered at x. Returns hit rects. */
export function hmenu(ctx, items, x, y, sel, t, o = {}) {
  const size = o.size ?? 24, spacing = o.spacing ?? 64;
  ctx.save();
  ctx.font = font('brush', size);
  const widths = items.map((it) => ctx.measureText(it.label).width);
  ctx.restore();
  const total = widths.reduce((a, b) => a + b, 0) + spacing * (items.length - 1);
  let cx = x - total / 2;
  const rects = [];
  items.forEach((it, i) => {
    const w = widths[i];
    ctx.save();
    ctx.font = font('brush', size);
    ctx.fillStyle = PAL.ink;
    ctx.globalAlpha *= it.disabled ? 0.35 : 1;
    ctx.fillText(it.label, cx, y);
    if (it.sub) { ctx.font = font('en', 11, 'italic'); ctx.fillStyle = PAL.ink2; ctx.textAlign = 'center'; ctx.fillText(it.sub, cx + w / 2, y + 16); }
    ctx.restore();
    if (i === sel) {
      brushUnderline(ctx, cx - 4, y + 24, w + 8, o.accent || PAL.ink, i * 5 + 3, 0.85);
      nibPointer(ctx, cx - 22, y - size * 0.35, t);
    }
    rects.push({ x: cx - 26, y: y - size, w: w + 40, h: size + 26, i });
    cx += w + spacing;
  });
  return rects;
}

/** Wrap with balanced rows: no 1–3 character widows on the last line. */
export function wrapBalanced(ctx, s, maxWidth) {
  const rows = wrap(ctx, s, maxWidth);
  if (rows.length < 2) return rows;
  const last = rows[rows.length - 1];
  if (last.length > Math.max(4, rows[0].length * 0.4)) return rows;
  const total = ctx.measureText(s).width;
  for (let w = Math.ceil(total / rows.length); w <= maxWidth; w += 8) {
    const r = wrap(ctx, s, w);
    if (r.length === rows.length) return r;
  }
  return rows;
}

// Cached layout for static text (story/ending). Hand-placed `rows` are used as-is
// (a row that would overflow on this system's font is balanced-wrapped on its own);
// without rows, falls back to wrapBalanced. Keyed by font|width|text.
const rowCache = new Map();
export function layoutRows(ctx, s, maxWidth, rows) {
  const key = ctx.font + '|' + maxWidth + '|' + s;
  let out = rowCache.get(key);
  if (out) return out;
  const squash = (v) => v.replace(/\s+/g, '');
  if (rows && squash(rows.join('')) === squash(s)) {
    out = [];
    for (const r of rows) {
      if (ctx.measureText(r).width <= maxWidth) out.push(r);
      else out.push(...wrapBalanced(ctx, r, maxWidth));
    }
  } else out = wrapBalanced(ctx, s, maxWidth);
  if (rowCache.size > 200) rowCache.clear();
  rowCache.set(key, out);
  return out;
}

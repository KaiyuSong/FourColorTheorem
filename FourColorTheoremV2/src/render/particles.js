// Pooled particles (plan §6.5). World-space; layer 1 = foreground parallax (1.15×).
import { PAL, rgba } from './palette.js';
import { starPath } from './ink.js';

const TAU = Math.PI * 2;

/**
 * @typedef {Object} Particle
 * @property {boolean} on @property {string} type
 * @property {number} x @property {number} y @property {number} vx @property {number} vy
 * @property {number} life @property {number} max @property {number} size @property {string} color
 * @property {number} rot @property {number} vr @property {number} g @property {number} drag
 * @property {number} floorY @property {number} layer @property {number} seed
 */

export function createParticles(max = 512) {
  /** @type {Particle[]} */
  const pool = [];
  for (let i = 0; i < max; i++) pool.push({ on: false, type: '', x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 1, color: '#000', rot: 0, vr: 0, g: 0, drag: 0, floorY: Infinity, layer: 0, seed: 0 });
  let cursor = 0;
  let rnd = Math.random; // render-only randomness is fine here
  let reduced = false;

  function alloc() {
    for (let n = 0; n < max; n++) {
      const p = pool[cursor];
      cursor = (cursor + 1) % max;
      if (!p.on) return p;
    }
    // pool exhausted: recycle the oldest-ish (cursor) unless it's a persistent stain
    const p = pool[cursor];
    cursor = (cursor + 1) % max;
    return p;
  }

  /** @param {Partial<Particle>} o */
  const DUMMY = { on: false };
  function spawn(type, x, y, o = {}) {
    // reduced motion: no ambient drift or speed streaks, half the decorative bursts
    if (reduced && (type === 'scrap' || type === 'speed' || ((type === 'stroke' || type === 'dust') && rnd() < 0.5))) return DUMMY;
    const p = alloc();
    p.on = true; p.type = type; p.x = x; p.y = y;
    p.vx = o.vx ?? 0; p.vy = o.vy ?? 0;
    p.max = p.life = o.life ?? 0.6;
    p.size = o.size ?? 2; p.color = o.color ?? PAL.ink;
    p.rot = o.rot ?? rnd() * TAU; p.vr = o.vr ?? 0;
    p.g = o.g ?? 0; p.drag = o.drag ?? 0;
    p.floorY = o.floorY ?? Infinity; p.layer = o.layer ?? 0; p.seed = rnd() * 100;
    return p;
  }

  const api = {
    setReduced(v) { reduced = !!v; },
    spawn,
    /** Burst helpers */
    dust(x, y, n = 6, dir = 0, color = '#B8AC92') {
      for (let i = 0; i < n; i++) {
        const a = Math.PI + rnd() * Math.PI;
        const s = 30 + rnd() * 60;
        spawn('dust', x + (rnd() - 0.5) * 8, y - 1, { vx: Math.cos(a) * s + dir * 40, vy: Math.sin(a) * s * 0.5, life: 0.35 + rnd() * 0.3, size: 1.5 + rnd() * 2.2, color, drag: 3, g: 60 });
      }
    },
    iceChips(x, y, n = 4, dir = 0) {
      for (let i = 0; i < n; i++) {
        spawn('iceChip', x + (rnd() - 0.5) * 6, y - 1, { vx: -dir * (40 + rnd() * 80) + (rnd() - 0.5) * 40, vy: -40 - rnd() * 90, life: 0.4 + rnd() * 0.25, size: 1 + rnd() * 1.6, color: rnd() < 0.5 ? '#FFFFFF' : PAL.frost.light, g: 420, drag: 1 });
      }
    },
    sparks(x, y, color, n = 4) {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + rnd() * 0.5;
        const s = 70 + rnd() * 50;
        spawn('spark', x, y, { vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.55, size: 4 + rnd() * 2, color, drag: 4, vr: (rnd() - 0.5) * 8 });
      }
      spawn('ring', x, y, { life: 0.45, size: 6, color });
    },
    inkSplat(x, y, floorY) {
      for (let i = 0; i < 16; i++) {
        const a = -Math.PI / 2 + (rnd() - 0.5) * 2.6;
        const s = 80 + rnd() * 170;
        spawn('inkDrop', x, y, { vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1.2, size: 1.2 + rnd() * 2.4, color: PAL.ink, g: 900, floorY });
      }
      spawn('stain', x, floorY, { life: 9999, size: 7, color: PAL.ink });
    },
    strokes(x, y, colors, n = 18) {
      for (let i = 0; i < n; i++) {
        const a = rnd() * TAU, s = 160 + rnd() * 260;
        spawn('stroke', x, y, { vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.8 + rnd() * 0.4, size: 6 + rnd() * 10, color: colors[i % colors.length], drag: 2.2, rot: a });
      }
    },
    ember(x, y) {
      spawn('ember', x, y, { vx: (rnd() - 0.5) * 20, vy: -30 - rnd() * 40, life: 0.8 + rnd() * 0.8, size: 1 + rnd() * 1.4, color: rnd() < 0.5 ? PAL.flameCore : PAL.flameMid, drag: 0.5 });
    },
    scrap(x, y, speed = 0) {
      spawn('scrap', x, y, { vx: speed + (rnd() - 0.3) * 20, vy: (rnd() - 0.5) * 16, life: 2.5 + rnd() * 2, size: 2 + rnd() * 3, color: rnd() < 0.7 ? '#E9DFC8' : PAL.pencil, vr: (rnd() - 0.5) * 6, layer: 1 });
    },
    smoke(x, y) {
      spawn('smoke', x, y, { vx: (rnd() - 0.5) * 8, vy: -14 - rnd() * 10, life: 1.4, size: 3 + rnd() * 2, color: PAL.ink2 });
    },
    speedLine(x, y, dir, len) {
      spawn('speed', x, y, { vx: 0, vy: 0, life: 0.18, size: len, color: PAL.ink, rot: dir });
    },
    clearStains() { for (const p of pool) if (p.on && (p.type === 'stain' || p.type === 'inkDrop')) p.on = false; },
    clear() { for (const p of pool) p.on = false; },
    count() { let n = 0; for (const p of pool) if (p.on) n++; return n; },

    /** @param {number} dt @param {number} windPush px/s applied to scraps/dust (gust) */
    update(dt, windPush = 0) {
      for (const p of pool) {
        if (!p.on) continue;
        if (p.type !== 'stain') p.life -= dt;
        if (p.life <= 0) { p.on = false; continue; }
        if (p.type === 'scrap' || p.type === 'dust') p.vx += windPush * dt * (p.type === 'scrap' ? 3 : 1);
        if (p.type === 'ember') p.vx += Math.sin((p.life + p.seed) * 6) * 30 * dt;
        p.vy += p.g * dt;
        if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; }
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.rot += p.vr * dt;
        if (p.type === 'inkDrop' && p.y >= p.floorY && p.vy > 0) {
          // lands as a little permanent blot (until respawn)
          p.type = 'stain'; p.y = p.floorY; p.life = 9999; p.size = p.size * 1.4;
        }
      }
    },

    /** Draw particles of `layer` with world→screen offset. */
    draw(ctx, camX, layer = 0) {
      const ox = layer === 1 ? -camX * 1.15 : -camX;
      ctx.save();
      for (const p of pool) {
        if (!p.on || p.layer !== layer) continue;
        let x = p.x + ox;
        if (layer === 1) x = ((x % 1100) + 1100) % 1100 - 70;
        const y = p.y;
        if (x < -80 || x > 1040) continue;
        const k = p.life / p.max;
        switch (p.type) {
          case 'dust':
            ctx.globalAlpha = k * 0.7; ctx.fillStyle = p.color;
            ctx.beginPath(); ctx.arc(x, y, p.size * (1.4 - k * 0.4), 0, TAU); ctx.fill(); break;
          case 'iceChip':
            ctx.globalAlpha = Math.min(1, k * 1.5); ctx.fillStyle = p.color;
            ctx.fillRect(x - p.size / 2, y - p.size / 2, p.size, p.size);
            ctx.strokeStyle = rgba(PAL.frost.dark, 0.5); ctx.lineWidth = 0.5; ctx.strokeRect(x - p.size / 2, y - p.size / 2, p.size, p.size); break;
          case 'spark':
            ctx.globalAlpha = Math.min(1, k * 1.6);
            ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot);
            ctx.beginPath(); starPath(ctx, 0, 0, p.size * (0.5 + k * 0.5));
            ctx.fillStyle = p.color; ctx.fill(); ctx.lineWidth = 0.8; ctx.strokeStyle = PAL.ink; ctx.stroke();
            ctx.restore(); break;
          case 'ring':
            ctx.globalAlpha = k * 0.6; ctx.strokeStyle = p.color; ctx.lineWidth = 3 * k + 0.5;
            ctx.beginPath(); ctx.arc(x, y, p.size + (1 - k) * 22, 0, TAU); ctx.stroke(); break;
          case 'inkDrop':
            ctx.globalAlpha = 1; ctx.fillStyle = p.color;
            ctx.beginPath(); ctx.ellipse(x, y, p.size, p.size * (1 + Math.min(1, Math.abs(p.vy) / 400)), Math.atan2(p.vy, p.vx) + Math.PI / 2, 0, TAU); ctx.fill(); break;
          case 'stain':
            ctx.globalAlpha = 0.75; ctx.fillStyle = p.color;
            ctx.beginPath(); ctx.ellipse(x, y - 0.5, p.size, p.size * 0.35, 0, 0, TAU); ctx.fill(); break;
          case 'stroke': {
            ctx.globalAlpha = Math.min(1, k * 1.4) * 0.85;
            ctx.strokeStyle = p.color; ctx.lineCap = 'round'; ctx.lineWidth = p.size * 0.5;
            const l = p.size * 1.6;
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - Math.cos(p.rot) * l, y - Math.sin(p.rot) * l); ctx.stroke(); break;
          }
          case 'ember': {
            ctx.globalAlpha = Math.min(1, k * 2);
            ctx.fillStyle = p.color;
            ctx.beginPath(); ctx.arc(x, y, p.size, 0, TAU); ctx.fill();
            ctx.globalAlpha *= 0.3; ctx.beginPath(); ctx.arc(x, y, p.size * 3, 0, TAU); ctx.fill(); break;
          }
          case 'scrap':
            ctx.globalAlpha = Math.min(1, k * 2) * 0.8;
            ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot);
            ctx.fillStyle = p.color; ctx.fillRect(-p.size, -p.size * 0.5, p.size * 2, p.size);
            ctx.strokeStyle = rgba(PAL.ink, 0.35); ctx.lineWidth = 0.5; ctx.strokeRect(-p.size, -p.size * 0.5, p.size * 2, p.size);
            ctx.restore(); break;
          case 'smoke':
            ctx.globalAlpha = k * 0.22; ctx.fillStyle = p.color;
            ctx.beginPath(); ctx.arc(x, y, p.size * (2 - k), 0, TAU); ctx.fill(); break;
          case 'speed':
            ctx.globalAlpha = k * 0.5; ctx.strokeStyle = p.color; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - p.rot * p.size, y); ctx.stroke(); break;
          default: break;
        }
      }
      ctx.restore();
    },
  };
  return api;
}

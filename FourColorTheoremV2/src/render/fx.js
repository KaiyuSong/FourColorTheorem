// Screen-space effects: shake, flash, eraser smudge, watercolor flood, page slide, page turn (plan §6.5).
import { PAL, rgba, REGION_KEYS, tri, font } from './palette.js';
import { noise1, easeOut, easeInOut, clamp } from './ink.js';
import { tornEdge } from './paper.js';

const W = 960, H = 640, TAU = Math.PI * 2;

export function createFx() {
  let reduced = false;
  let shakeAmp = 0, shakeT = 0;
  let flashA = 0;
  /** @type {{x:number,y:number,t:number}|null} */
  let smudge = null;
  /** @type {{x:number,y:number,keys:string[],t:number,dur:number,maxR:number}|null} */
  let flood = null;
  /** @type {{snap:HTMLCanvasElement,t:number,dur:number,label:string}|null} */
  let slide = null;
  /** @type {{snap:HTMLCanvasElement,t:number,dur:number}|null} */
  let turn = null;

  const fx = {
    setReduced(v) { reduced = !!v; },
    shake(px = 6) { if (!reduced) { shakeAmp = Math.max(shakeAmp, px); shakeT = 0; } },
    flash(a = 0.35) { flashA = Math.max(flashA, a); },
    smudge(x, y) { smudge = { x, y, t: 0 }; },
    /** Start a watercolor flood from screen point (x,y). keys: region keys to bloom (finale: all four). */
    flood(x, y, keys, dur = 0.9) {
      const maxR = Math.max(Math.hypot(x, y), Math.hypot(W - x, y), Math.hypot(x, H - y), Math.hypot(W - x, H - y)) + 60;
      flood = { x, y, keys, t: 0, dur, maxR };
    },
    clearFlood() { flood = null; },
    get flooding() { return !!flood; },
    floodProgress() { return flood ? clamp(flood.t / flood.dur, 0, 1) : 0; },
    pageSlide(snap, label = '') { slide = { snap, t: 0, dur: reduced ? 0.3 : 0.66, label }; },
    get sliding() { return !!slide; },
    slideProgress() { return slide ? clamp(slide.t / slide.dur, 0, 1) : 1; },
    pageTurn(snap) { turn = { snap, t: 0, dur: reduced ? 0.2 : 0.45 }; },
    get turning() { return !!turn; },

    update(dt) {
      if (shakeAmp > 0) { shakeT += dt; shakeAmp *= Math.exp(-dt / 0.08); if (shakeAmp < 0.2) shakeAmp = 0; }
      flashA = Math.max(0, flashA - dt * 6);
      if (smudge) { smudge.t += dt; if (smudge.t > 0.5) smudge = null; }
      if (flood) flood.t += dt;
      if (slide) { slide.t += dt; if (slide.t > slide.dur) slide = null; }
    },
    /** Scene page-turn advances in every scene (independent of the paused world). */
    updateTurn(dt) {
      if (turn) { turn.t += dt; if (turn.t > turn.dur) turn = null; }
    },
    /** Drop level-bound transients (restart / re-entry). */
    clearTransient() { slide = null; smudge = null; flashA = 0; shakeAmp = 0; },

    offset() {
      if (!shakeAmp) return [0, 0];
      return [Math.sin(shakeT * 91) * shakeAmp, Math.cos(shakeT * 73) * shakeAmp * 0.7];
    },

    /** Path of the flood's leading wet edge (largest ring), for clipping the colored layer. */
    floodPath(ctx, grow = 1) {
      if (!flood) return false;
      ringPath(ctx, flood, 0, grow);
      return true;
    },

    /** Multiply-blend watercolor rings. Call in screen space. */
    drawFlood(ctx) {
      if (!flood) return;
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      const rings = 4;
      for (let k = rings - 1; k >= 0; k--) {
        const key = flood.keys[k % flood.keys.length];
        const t = tri(key);
        ctx.beginPath();
        if (!ringPath(ctx, flood, k, 1)) continue;
        ctx.fillStyle = rgba(k % 2 ? t.light : t.main, 0.12);
        ctx.fill();
        ctx.lineWidth = 5;
        ctx.strokeStyle = rgba(t.dark, 0.12);
        ctx.stroke();
      }
      ctx.restore();
    },

    /** Overlays drawn after the world (screen space). */
    drawOverlay(ctx) {
      if (smudge) {
        const p = smudge.t / 0.5;
        ctx.save();
        ctx.globalAlpha = (1 - p) * 0.85;
        ctx.translate(smudge.x, smudge.y);
        ctx.rotate(-0.7);
        const len = 40 + easeOut(p * 2) * 120;
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        for (let i = 0; i <= 12; i++) {
          const x = -len / 2 + (i / 12) * len;
          ctx.lineTo(x, -14 + noise1(i * 1.3, 7) * 3);
        }
        for (let i = 12; i >= 0; i--) {
          const x = -len / 2 + (i / 12) * len;
          ctx.lineTo(x, 14 + noise1(i * 1.1, 9) * 3);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = rgba(PAL.eraser.dark, 0.5);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }
      if (flashA > 0) {
        ctx.fillStyle = `rgba(255,255,255,${flashA})`;
        ctx.fillRect(0, 0, W, H);
      }
    },

    /** Page slide (fall to previous level): old page rolls up off-screen. */
    drawSlide(ctx) {
      if (!slide) return;
      const p = easeInOut(slide.t / slide.dur);
      const y = -p * (H + 40);
      ctx.save();
      // shadow cast by the lifting page
      const sh = ctx.createLinearGradient(0, y + H, 0, y + H + 40);
      sh.addColorStop(0, 'rgba(20,18,16,0.35)');
      sh.addColorStop(1, 'rgba(20,18,16,0)');
      ctx.fillStyle = sh;
      ctx.fillRect(0, y + H, W, 40);
      ctx.beginPath();
      ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.lineTo(W, y + H);
      tornEdge(ctx, 0, W, y + H, 13, 4);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(slide.snap, 0, y, W, H);
      ctx.restore();
      // longitude ticks + label along the bottom edge
      ctx.save();
      ctx.strokeStyle = rgba(PAL.ink, 0.6);
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 8; x < W; x += 24) { ctx.moveTo(x, y + H - 2); ctx.lineTo(x, y + H - ((x / 24) % 5 === 0 ? 12 : 6)); }
      ctx.stroke();
      if (slide.label) {
        ctx.fillStyle = PAL.ink;
        ctx.font = font('brush', 18);
        ctx.textAlign = 'center';
        ctx.fillText(slide.label, W / 2, y + H - 18);
      }
      ctx.restore();
    },

    /** Scene page-turn: old scene wiped right→left with a paper edge shadow. */
    drawTurn(ctx) {
      if (!turn) return;
      const p = easeInOut(turn.t / turn.dur);
      const edge = W * (1 - p);
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, edge, H); ctx.clip();
      ctx.drawImage(turn.snap, 0, 0, W, H);
      ctx.restore();
      const g = ctx.createLinearGradient(edge, 0, edge + 30, 0);
      g.addColorStop(0, 'rgba(20,18,16,0.35)');
      g.addColorStop(1, 'rgba(20,18,16,0)');
      ctx.fillStyle = g;
      ctx.fillRect(edge, 0, 30, H);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fillRect(edge - 2, 0, 2, H);
    },
  };

  function ringPath(ctx, f, k, grow) {
    const delay = k * 0.07 * (f.dur / 0.9);
    const t = clamp((f.t - delay) / (f.dur * 0.8), 0, 1);
    if (t <= 0) return false;
    const r = easeOut(t) * f.maxR * (1 - k * 0.06) * grow;
    const n = 72;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * TAU;
      const q = 1 + 0.09 * noise1(a * 3 + k * 4.1, 31) + 0.04 * noise1(a * 11 + k, 17);
      const x = f.x + Math.cos(a) * r * q, y = f.y + Math.sin(a) * r * q;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    return true;
  }

  return fx;
}

export { REGION_KEYS };

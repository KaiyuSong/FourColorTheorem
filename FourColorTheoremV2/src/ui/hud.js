// Torn paper HUD strip (plan §5.5).
import { PAL, font, rgba, tri, levelKey } from '../render/palette.js';
import { clamp, easeOut } from '../render/ink.js';
import { tornEdge } from '../render/paper.js';
import { drawInkDrop, coinPath } from '../render/sprites.js';
import { fmtTime, text } from './widgets.js';
import { RESULTS } from '../story/script.js';

const W = 960;

export function createHud() {
  let coinBump = 0, lifeBump = 0;
  let popups = []; // {text, t}
  const hud = {
    event(e) {
      if (e.type === 'coin') coinBump = 1;
      else if (e.type === 'extraLife') { lifeBump = 1; popups.push({ text: RESULTS.bonus, t: 0 }); }
      else if (e.type === 'death') lifeBump = -1;
      else if (e.type === 'checkpoint') coinBump = 1;
    },
    update(dt) {
      coinBump = Math.max(0, coinBump - dt * 4);
      lifeBump = lifeBump > 0 ? Math.max(0, lifeBump - dt * 2.5) : Math.min(0, lifeBump + dt * 2.5);
      for (const p of popups) p.t += dt;
      popups = popups.filter((p) => p.t < 2.6);
    },
    /** @param {any} state */
    draw(ctx, state, t) {
      const lv = state.level;
      const def = lv.def || {};
      const key = levelKey(def, state.levelIndex);
      ctx.save();
      // strip
      ctx.fillStyle = 'rgba(30,24,18,0.12)';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W, 0); ctx.lineTo(W, 43); tornEdge(ctx, 0, W, 43, 21, 3); ctx.closePath(); ctx.fill();
      ctx.fillStyle = rgba(PAL.paper.light, 0.88);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W, 0); ctx.lineTo(W, 40); tornEdge(ctx, 0, W, 40, 21, 3); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = rgba(PAL.ink, 0.25); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(W, 40); tornEdge(ctx, 0, W, 40, 21, 3); ctx.stroke();

      // lives
      const ls = 1 + Math.abs(lifeBump) * 0.35;
      ctx.save(); ctx.translate(26, 22); ctx.scale(ls, ls);
      drawInkDrop(ctx, 0, 0, 1.15, lifeBump < 0 ? PAL.ember.dark : PAL.ink);
      ctx.restore();
      text(ctx, `× ${state.lives}`, 42, 27, { font: font('mono', 17, 'bold') });

      // pigment count: italic + wet dot while pending
      const total = state.stats.coinsTotal;
      let banked = 0, pending = 0;
      for (const c of state.coins) { if (c.banked) banked++; else if (c.collected) pending++; }
      const have = state.stats.coinsCollected ?? banked + pending;
      const cs = 1 + coinBump * 0.3;
      const ckey = key === 'all' ? 'wheat' : key;
      ctx.save(); ctx.translate(122, 22); ctx.scale(cs, cs);
      ctx.beginPath(); coinPath(ctx, 0, 0, 1);
      ctx.fillStyle = tri(ckey).main; ctx.fill(); ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(-2.6, 0.5, 1.3, 2.4, 0.4, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      const wet = pending > 0;
      text(ctx, `${have}/${total}`, 138, 27, { font: font('mono', 17, wet ? 'italic bold' : 'bold'), color: wet ? PAL.ink2 : PAL.ink });
      if (wet) {
        ctx.fillStyle = tri(ckey).main;
        ctx.font = font('mono', 17, 'italic bold');
        ctx.beginPath(); ctx.arc(138 + ctx.measureText(`${have}/${total}`).width + 8 + 2, 14 + Math.sin(t * 4) * 1, 2.4, 0, Math.PI * 2); ctx.fill();
      }

      // mechanism badges (helpers only — the real warnings are in the scene)
      let bx = W / 2 - 20;
      if (state.wind) { drawVane(ctx, bx, 21, state.wind, t); bx += 40; }
      if (state.fire) drawEmberBadge(ctx, bx, 22, state.fire, t);

      // level name + timer
      ctx.textAlign = 'right';
      text(ctx, fmtTime(state.stats.frames), W - 16, 27, { font: font('mono', 16), align: 'right', color: PAL.ink });
      text(ctx, def.name || `第 ${state.levelIndex + 1} 页`, W - 112, 28, { font: font('brush', 22), align: 'right' });
      ctx.restore();

      // pop-up notes (extra life)
      for (const p of popups) {
        const a = p.t < 0.3 ? p.t / 0.3 : p.t > 2.1 ? 1 - (p.t - 2.1) / 0.5 : 1;
        text(ctx, p.text, 26, 64 - easeOut(p.t) * 6, { font: font('brush', 18), alpha: clamp(a, 0, 1), color: PAL.ember.dark });
      }
    },
  };
  return hud;
}

function drawVane(ctx, x, y, wind, t) {
  let ang;
  if (wind.phase === 'gust') ang = 0 + Math.sin(t * 30) * 0.08;
  else if (wind.phase === 'warn') ang = -Math.PI / 2 + wind.progress * Math.PI / 2 + Math.sin(t * 20) * 0.2 * wind.progress;
  else ang = -Math.PI / 2 + Math.sin(t * 0.8) * 0.15;
  if ((wind.dir || 1) < 0) ang = Math.PI - ang;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.strokeStyle = rgba(PAL.ink, 0.25); ctx.stroke();
  ctx.strokeStyle = PAL.ink;
  ctx.rotate(ang);
  ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(9, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(4, -3.5); ctx.lineTo(4, 3.5); ctx.closePath(); ctx.fillStyle = PAL.ink; ctx.fill();
  ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(-13, -4); ctx.lineTo(-6, 0); ctx.lineTo(-13, 4); ctx.closePath();
  ctx.fillStyle = wind.phase === 'calm' ? PAL.paper.dark : PAL.wheat.main; ctx.fill(); ctx.stroke();
  ctx.restore();
}

function drawEmberBadge(ctx, x, y, fire, t) {
  let heat = 0;
  for (const g of ['A', 'B']) {
    const ph = fire[g];
    if (!ph) continue;
    if (ph.phase === 'on') heat = Math.max(heat, 1);
    else if (ph.phase === 'warn') heat = Math.max(heat, 0.3 + ph.progress * 0.6);
  }
  ctx.save();
  ctx.translate(x, y);
  if (heat > 0) {
    const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 16);
    g.addColorStop(0, `rgba(240,138,60,${heat * 0.6})`);
    g.addColorStop(1, 'rgba(240,138,60,0)');
    ctx.fillStyle = g; ctx.fillRect(-16, -16, 32, 32);
  }
  ctx.beginPath(); ctx.ellipse(0, 3, 7, 5, 0, 0, Math.PI * 2);
  const r = Math.round(106 + 130 * heat), gg = Math.round(101 + 20 * heat), b = Math.round(112 - 70 * heat);
  ctx.fillStyle = `rgb(${r},${gg},${b})`; ctx.fill();
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.2; ctx.stroke();
  if (heat >= 1) {
    ctx.beginPath(); ctx.moveTo(-4, 0); ctx.quadraticCurveTo(-3, -9, 0, -12 + Math.sin(t * 12)); ctx.quadraticCurveTo(3, -9, 4, 0);
    ctx.fillStyle = PAL.flameMid; ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

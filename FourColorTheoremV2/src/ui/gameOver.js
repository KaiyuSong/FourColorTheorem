// "Out of ink": the inkwell dries, then the cartographer dips the pen again (plan §5.4, §7.3).
import { PAL, font, rgba } from '../render/palette.js';
import { clamp, easeOut, noise1 } from '../render/ink.js';
import { text, hmenu, createMenuState, keyHint } from './widgets.js';
import { GAME_OVER } from '../story/script.js';

const W = 960, H = 640, TAU = Math.PI * 2;

export function createGameOver(app) {
  let t = 0;
  let leaving = -1;
  const items = () => [{ label: GAME_OVER.button, sub: 'Dip the pen' }];
  const m = createMenuState(items);

  function go() {
    if (leaving >= 0 || t < 0.8) return;
    app.audio.ui('confirm');
    leaving = 0;
  }

  return {
    name: 'gameOver',
    wantsSim: false,
    opaque: false,
    enter() { app.audio.music(null); },
    update(dt) {
      t += dt;
      if (leaving >= 0) {
        leaving += dt;
        if (leaving > 0.5) {
          app.scenes.pop();
          app.call('continueAfterGameOver');
          app.audio.music('level' + app.state.levelIndex);
        }
      }
    },
    render(ctx) {
      // the page darkens as the ink pools and dries
      const a = easeOut(clamp(t / 0.8, 0, 1));
      ctx.fillStyle = rgba(PAL.paper.main, 0.7 * a);
      ctx.fillRect(0, 0, W, H);
      // ink puddle: spreads, then dries from the edges (cracked rim)
      const spread = easeOut(clamp(t / 1.2, 0, 1));
      const dry = clamp((t - 1.0) / 2, 0, 1);
      const cx = W / 2, cy = 250, R = 140 * spread;
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i <= 64; i++) {
        const ang = (i / 64) * TAU;
        const q = 1 + 0.16 * noise1(ang * 3, 5) + 0.06 * noise1(ang * 11, 8);
        const x = cx + Math.cos(ang) * R * q, y = cy + Math.sin(ang) * R * q * 0.55;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = rgba(PAL.ink, 0.9 * a * (1 - dry * 0.45));
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = rgba(PAL.inkDeep, 0.6 * a);
      ctx.stroke();
      // cracks as it dries
      if (dry > 0) {
        ctx.clip();
        ctx.strokeStyle = rgba(PAL.paper.dark, dry * 0.7);
        ctx.lineWidth = 1;
        for (let k = 0; k < 12; k++) {
          const ang = (k / 12) * TAU + 0.3;
          ctx.beginPath();
          let x = cx + Math.cos(ang) * R * 0.15, y = cy + Math.sin(ang) * R * 0.08;
          ctx.moveTo(x, y);
          for (let s = 1; s <= 5; s++) {
            x += Math.cos(ang + noise1(k * 5 + s, 3) * 0.8) * R * 0.18 * dry;
            y += Math.sin(ang + noise1(k * 7 + s, 4) * 0.8) * R * 0.1 * dry;
            ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      }
      ctx.restore();
      // empty nib lying in the puddle
      ctx.save();
      ctx.translate(cx + 30, cy + 10);
      ctx.rotate(-0.9);
      ctx.globalAlpha = a;
      ctx.beginPath(); ctx.moveTo(-9, 3); ctx.quadraticCurveTo(-10, -12, 0, -26); ctx.quadraticCurveTo(10, -12, 9, 3); ctx.closePath();
      ctx.fillStyle = PAL.steel; ctx.fill(); ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -24); ctx.lineTo(0, -8); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -7, 2.4, 0, TAU); ctx.fillStyle = PAL.ink; ctx.fill();
      ctx.restore();

      const ta = clamp((t - 0.6) / 0.6, 0, 1);
      text(ctx, GAME_OVER.title, W / 2, 420, { font: font('brush', 44), align: 'center', alpha: ta });
      text(ctx, GAME_OVER.line, W / 2, 458, { font: font('brush', 22), align: 'center', alpha: ta });
      text(ctx, GAME_OVER.en, W / 2, 482, { font: font('en', 13, 'italic'), align: 'center', color: PAL.ink2, alpha: ta });
      if (t > 0.8) m.rects = hmenu(ctx, items(), W / 2, 540, 0, t, { size: 26 });
      if (leaving >= 0) {
        // a fresh drop of ink lands and floods the page
        const p = easeOut(leaving / 0.5);
        ctx.fillStyle = rgba(PAL.paper.light, p);
        ctx.fillRect(0, 0, W, H);
      }
    },
    key(k) { if (k === 'confirm' || k === 'space' || k === 'e') go(); },
    pointer(x, y, type) { if (type === 'down' && m.hit(x, y) >= 0) go(); },
  };
}

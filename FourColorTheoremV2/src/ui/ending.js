// Ending: the four regions color in one by one, the closing text, then the credits roll (plan §5.4, §7.4, §7.5).
import { PAL, font, rgba } from '../render/palette.js';
import { clamp, easeOut } from '../render/ink.js';
import { text, layoutRows, keyHint } from './widgets.js';
import { buildAtlas, drawRegion, drawCoast, drawJunction } from './atlas.js';
import { ENDING, CREDITS } from '../story/script.js';

const W = 960, H = 640;
const LINE_T = 2.4;

export function createEnding(app) {
  let t = 0;
  let creditsT = -1;
  const atlas = buildAtlas(W / 2, 150, 105, 5);
  const textStart = 3.0;
  const textEnd = textStart + ENDING.lines.length * LINE_T + 2.5;
  let dotT = -1;

  return {
    name: 'ending',
    wantsSim: false,
    enter() { app.audio.music('ending'); },
    update(dt) {
      t += dt;
      if (creditsT < 0 && t > textEnd) creditsT = 0;
      if (creditsT >= 0) creditsT += dt;
      if (dotT < 0 && t > textStart + 5 * LINE_T + 0.8) { dotT = 0; app.audio.ui('dot'); }
      if (dotT >= 0) dotT += dt;
    },
    render(ctx) {
      app.renderer.drawPage(0.5);
      if (creditsT < 0) {
        drawCoast(ctx, atlas, 0.35);
        for (let i = 0; i < 4; i++) {
          const f = clamp((t - 0.4 - i * 0.6) / 0.9, 0, 1);
          drawRegion(ctx, atlas, i, f);
          if (f > 0 && f < 0.1) { /* chime handled by music */ }
        }
        drawJunction(ctx, atlas, t, t > 3, false);
        // closing lines, each fading in
        ctx.save();
        let y = 300;
        ctx.font = font('brush', 21);
        ENDING.lines.forEach((ln, i) => {
          const a = clamp((t - textStart - i * LINE_T) / 0.9, 0, 1);
          const rows = layoutRows(ctx, ln, 760, ENDING.rows && ENDING.rows[i]);
          for (const r of rows) {
            if (a > 0) text(ctx, r, W / 2, y, { font: font('brush', 21), align: 'center', alpha: a });
            y += 28;
          }
        });
        const ea = clamp((t - textStart - ENDING.lines.length * LINE_T) / 1.2, 0, 1);
        if (ea > 0) {
          ctx.font = font('en', 14, 'italic');
          layoutRows(ctx, ENDING.en, 760, ENDING.enRows).forEach((r, k) => text(ctx, r, W / 2, y + 10 + k * 20, { font: font('en', 14, 'italic'), align: 'center', color: PAL.ink2, alpha: ea }));
        }
        ctx.restore();
        // Nib's little dot in the page margin: "到此一游"
        if (dotT >= 0) {
          const s = easeOut(clamp(dotT / 0.3, 0, 1));
          ctx.fillStyle = PAL.ink;
          ctx.beginPath(); ctx.arc(70, 590, 4.5 * s, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(78, 585, 1.4 * s, 0, Math.PI * 2); ctx.fill();
        }
        keyHint(ctx, ['Enter'], '跳到制作名单', W - 24, H - 22, { align: 'right', alpha: 0.5 });
      } else {
        // credits roll upward over a fully colored small atlas
        const y0 = H + 20 - creditsT * 42;
        const small = buildAtlasCached();
        ctx.save();
        ctx.globalAlpha = 0.25;
        for (let i = 0; i < 4; i++) drawRegion(ctx, small, i, 1);
        ctx.restore();
        CREDITS.forEach((c, i) => {
          const y = y0 + i * 56 + (i > 0 ? 30 : 0);
          if (y < -40 || y > H + 40) return;
          if (i === 0) text(ctx, c, W / 2, y, { font: font('en', 36, 'italic'), align: 'center' });
          else text(ctx, c, W / 2, y, { font: font('brush', i === CREDITS.length - 1 ? 28 : 22), align: 'center', color: i === CREDITS.length - 2 ? PAL.ink2 : PAL.ink });
        });
        const endY = y0 + CREDITS.length * 56 + 30;
        if (endY < H / 2) {
          keyHint(ctx, ['Enter'], '回到标题', W / 2, H - 40, { align: 'center', alpha: 0.7 });
        }
      }
    },
    key(k) {
      if (k !== 'confirm' && k !== 'space' && k !== 'esc' && k !== 'e') return;
      if (creditsT < 0) { creditsT = 0; return; }
      if (creditsT > 1) { app.audio.ui('confirm'); app.go.title(); }
    },
    pointer(x, y, type) { if (type === 'down') this.key('confirm'); },
  };
}

let smallAtlas = null;
function buildAtlasCached() {
  if (!smallAtlas) smallAtlas = buildAtlas(W / 2, H / 2, 250, 5);
  return smallAtlas;
}

// Three skippable story cards with code-drawn ink illustrations (plan §5.4, §7.1).
import { PAL, font, rgba, REGION_KEYS } from '../render/palette.js';
import { clamp, easeOut, easeInOut } from '../render/ink.js';
import { drawNib, drawEraser } from '../render/sprites.js';
import { text, layoutRows, keyHint, note } from './widgets.js';
import { buildAtlas, drawRegion, drawCoast } from './atlas.js';
import { INTRO } from '../story/script.js';

const W = 960, H = 640;
const CPS = 30; // characters per second

/** @param {() => void} onDone */
export function createStory(app, onDone) {
  let i = 0, t = 0, shown = 0;
  const atlas = buildAtlas(250, 300, 150, 8);
  let finished = false;

  const totalChars = (card) => card.lines.join('').length;

  function next() {
    const card = INTRO[i];
    if (shown < totalChars(card)) { shown = totalChars(card); t = Math.max(t, shown / CPS); return; }
    app.audio.ui('page');
    i++;
    t = 0; shown = 0;
    if (i >= INTRO.length) finish();
    else app.renderer.fx.pageTurn(app.renderer.snapshot());
  }
  function finish() {
    if (finished) return;
    finished = true;
    app.save.seenIntro = true;
    app.writeSave();
    onDone();
  }

  return {
    name: 'story',
    wantsSim: false,
    enter() { app.audio.music('title'); },
    update(dt) {
      if (finished) return;
      t += dt;
      const card = INTRO[i];
      shown = Math.min(totalChars(card), Math.floor(Math.max(0, t - 0.6) * CPS));
    },
    render(ctx) {
      if (i >= INTRO.length) { app.renderer.drawPage(); return; }
      const card = INTRO[i];
      app.renderer.drawPage(0.6);
      drawArt(ctx, card.art, t, atlas, app);
      // text on a pinned note at the right
      note(ctx, 500, 90, 420, 420, {
        rot: 0.008, seed: 20 + i, pinColor: PAL[REGION_KEYS[i]].main,
        draw: (g, w) => {
          g.font = font('brush', 21);
          let left = shown;
          const nRows = card.rows ? card.rows.reduce((n, r) => n + r.length, 0) : 8;
          const step = nRows > 8 ? 27 : 31, gap = nRows > 8 ? 6 : 8;
          let y = nRows > 8 ? 58 : 66;
          card.lines.forEach((ln, li) => {
            const vis = ln.slice(0, Math.max(0, left));
            left -= ln.length;
            const rows = layoutRows(g, ln, w - 60, card.rows && card.rows[li]);
            let used = 0;
            for (const row of rows) {
              const part = vis.slice(used, used + row.length);
              used += row.length;
              if (part) text(g, part, 30, y, { font: font('brush', 21) });
              y += step;
            }
            y += gap;
          });
          const done = shown >= totalChars(card);
          if (done) {
            g.font = font('en', 13, 'italic');
            const rows = layoutRows(g, card.en, w - 60);
            rows.forEach((r, k) => text(g, r, 30, y + 6 + k * 18, { font: font('en', 13, 'italic'), color: PAL.ink2 }));
          }
        },
      });
      // page dots
      for (let k = 0; k < INTRO.length; k++) {
        ctx.beginPath(); ctx.arc(W / 2 - 20 + k * 20, H - 60, k === i ? 5 : 3.5, 0, Math.PI * 2);
        ctx.fillStyle = k === i ? PAL.ink : rgba(PAL.ink, 0.3); ctx.fill();
      }
      keyHint(ctx, ['任意键'], '下一张', 24, H - 22, { alpha: 0.65 });
      keyHint(ctx, ['Esc'], '跳过', W - 24, H - 22, { align: 'right', alpha: 0.65 });
    },
    key(k) {
      if (k === 'esc') { app.audio.ui('back'); finish(); return; }
      next();
    },
    pointer(x, y, type) { if (type === 'down') next(); },
  };
}

function drawArt(ctx, art, t, atlas, app) {
  if (art === 'atlas') {
    drawCoast(ctx, atlas, 0.35);
    for (let r = 0; r < 4; r++) drawRegion(ctx, atlas, r, clamp((t - 0.3 - r * 0.35) / 0.9, 0, 1));
    text(ctx, '1 · 2 · 3 · 4', 250, 500, { font: font('en', 16, 'italic'), align: 'center', color: PAL.ink2, alpha: clamp(t - 1.8, 0, 1) });
  } else if (art === 'erasers') {
    drawCoast(ctx, atlas, 0.3);
    // colors drain from the page as the erasers creep in
    const drain = clamp(t / 4, 0, 1);
    for (let r = 0; r < 4; r++) {
      const f = clamp(1 - drain * 1.4 + r * 0.12, 0, 1);
      drawRegion(ctx, atlas, r, f >= 1 ? 1 : f > 0 ? 1 : 0, { desat: f < 1 });
      if (f > 0 && f < 1) {
        // white rub marks
        ctx.save();
        ctx.globalAlpha = (1 - f) * 0.6;
        ctx.fillStyle = PAL.paper.light;
        const [lx, ly] = atlas.labels[r];
        ctx.beginPath(); ctx.ellipse(lx, ly, 50 * (1 - f) + 10, 16, -0.4, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }
    // three erasers march in from the margin
    for (let k = 0; k < 3; k++) {
      const x = -40 + easeOut(clamp((t - k * 0.5) / 3, 0, 1)) * (150 + k * 70);
      const y = 430 + k * 34;
      ctx.save();
      ctx.translate(x, y); ctx.scale(1.8, 1.8);
      drawEraser(ctx, 0, 0, { dir: 1, state: 'walk', t: 0, id: 'r' + k }, t * 60 + k * 20);
      ctx.restore();
      // crumbs trail
      ctx.fillStyle = rgba(PAL.eraser.dark, 0.6);
      for (let c = 0; c < 6; c++) ctx.fillRect(x - 20 - c * 12, y - 2 + (c % 2) * 2, 2, 2);
    }
  } else if (art === 'nib') {
    // a pen stroke falls from the top and becomes Nib
    const drop = easeInOut(clamp(t / 0.8, 0, 1));
    const drawP = clamp((t - 0.8) / 1.4, 0, 1);
    ctx.save();
    // the long ink stroke
    ctx.strokeStyle = PAL.ink; ctx.lineCap = 'round'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(250, 60); ctx.quadraticCurveTo(280, 200, 250, 60 + drop * 330); ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.translate(250, 470);
    ctx.scale(4.2, 4.2);
    if (drawP > 0) drawNib(ctx, { x: 0, y: 0, facing: 1, anim: 'idle', animT: 0, walkDist: 0, climbDist: 0, vx: 0, vy: 0, time: t, scarf: PAL.moss.main, boil: Math.floor(t * 8), draw: 1 / 6 + drawP * 5 / 6 });
    ctx.restore();
    // a fold beside Nib, and a pigment drop
    ctx.save();
    ctx.globalAlpha = clamp((t - 2.2) / 0.6, 0, 1);
    ctx.setLineDash([5, 5]); ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(380, 330); ctx.lineTo(380, 470); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(43,42,51,0.2)'; ctx.fillRect(380, 330, 10, 140);
    ctx.restore();
    ctx.strokeStyle = rgba(PAL.ink, 0.5); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(90, 472); ctx.lineTo(440, 472); ctx.stroke();
  }
}

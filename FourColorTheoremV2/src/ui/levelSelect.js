// Level select: "this page of the atlas" — four mutually adjacent regions + the seam junction (plan §5.4).
import { PAL, font, rgba, tri, levelKey } from '../render/palette.js';
import { clamp, easeOut } from '../render/ink.js';
import { text, note, keyHint, stamp, fmtTime, nibPointer } from './widgets.js';
import { buildAtlas, drawRegion, drawRegionLabel, drawJunction, drawCoast, polyPath } from './atlas.js';
import { RESULTS } from '../story/script.js';

const W = 960, H = 640;

/** @param {{justColored?:number, sel?:number}} [opts] */
export function createLevelSelect(app, opts = {}) {
  const atlas = buildAtlas(320, 345, 238, 5);
  const n = app.levels.length;
  const prog = () => app.save.progress;
  const maxPlayable = () => Math.min(prog().unlocked || 0, n - 1);
  let sel = clamp(opts.sel ?? Math.min(maxPlayable(), n - 1), 0, n - 1);
  let t = 0;
  const flood = { idx: opts.justColored ?? -1, t: 0 };

  const regionFill = (i) => {
    const colored = i < (prog().unlocked || 0);
    if (!colored) return 0;
    if (i === flood.idx) return clamp((flood.t - 0.35) / 0.9, 0, 1);
    return 1;
  };

  function enter(i) {
    if (i > maxPlayable()) { app.audio.ui('back'); return; }
    app.audio.ui('confirm');
    app.go.play(i, 'select');
  }

  function bestOf(i) {
    const b = prog().best && prog().best[String(i)];
    return b || null;
  }

  return {
    name: 'levelSelect',
    wantsSim: false,
    enter() { app.audio.music('title'); },
    update(dt) {
      t += dt;
      if (flood.idx >= 0) {
        const before = flood.t;
        flood.t += dt;
        if (before < 0.3 && flood.t >= 0.3) app.audio.ui('flood');
      }
    },
    render(ctx) {
      app.renderer.drawPage(0.6);
      text(ctx, '地图册 · 第四页', 36, 52, { font: font('brush', 28) });
      text(ctx, 'The Atlas', 36, 72, { font: font('en', 13, 'italic'), color: PAL.ink2 });
      drawCoast(ctx, atlas, 0.4);
      for (let i = 0; i < 4 && i < n; i++) {
        drawRegion(ctx, atlas, i, regionFill(i), { selected: sel === i, dim: i > maxPlayable() });
      }
      // seams pulse when the finale is selected
      if (sel === 4) {
        ctx.save();
        ctx.strokeStyle = rgba(PAL.ink, 0.5 + 0.3 * Math.sin(t * 4));
        ctx.lineWidth = 3;
        ctx.setLineDash([6, 5]);
        for (const b of atlas.borders) {
          ctx.beginPath();
          b.forEach((p, k) => (k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
          ctx.stroke();
        }
        ctx.restore();
      }
      for (let i = 0; i < 4 && i < n; i++) {
        const inf = app.info[i];
        const locked = i > maxPlayable();
        drawRegionLabel(ctx, atlas, i, locked ? '未测绘' : inf.name, locked ? 'Unsurveyed' : inf.nameEn, { size: 22 });
      }
      if (n > 4) drawJunction(ctx, atlas, t, (prog().unlocked || 0) >= 5, sel === 4);
      if (n > 4) {
        const [jx, jy] = atlas.junction;
        text(ctx, maxPlayable() >= 4 ? app.info[4].name : '未测绘', jx + 26, jy - 30, { font: font('brush', 17), color: PAL.ink });
      }
      // selection pointer
      const [px, py] = sel < 4 ? atlas.labels[sel] : [atlas.junction[0], atlas.junction[1] - 40];
      nibPointer(ctx, px - 70 + (sel === 4 ? 40 : 0), py - 8, t);

      // side note
      const inf = app.info[sel];
      const locked = sel > maxPlayable();
      const b = bestOf(sel);
      const key = levelKey(inf.def, sel);
      note(ctx, 610, 110, 320, 430, {
        rot: 0.01, seed: 40 + sel, pinColor: key === 'all' ? PAL.wheat.main : tri(key).main,
        draw: (g, w) => {
          text(g, `第 ${sel + 1} 页`, 26, 50, { font: font('ui', 13), color: PAL.ink2 });
          if (locked) {
            text(g, '未测绘', w / 2, 120, { font: font('brush', 40), align: 'center', color: PAL.pencil });
            text(g, '先给前一片土地上色。', w / 2, 160, { font: font('brush', 18), align: 'center', color: PAL.ink2 });
            return;
          }
          text(g, inf.name, 26, 100, { font: font('brush', 40), color: key === 'all' ? PAL.ink : tri(key).dark });
          text(g, inf.nameEn, 28, 124, { font: font('en', 14, 'italic'), color: PAL.ink2 });
          g.font = font('brush', 17);
          text(g, inf.def.note || '', 26, 160, { font: font('brush', 17), maxWidth: w - 50 });
          const rows = [
            ['最佳时间', b ? fmtTime(b.frames) : '—'],
            ['色晶', `${b ? b.coins : bankedCount(app, sel)} / ${inf.total}`],
            ['最少失误', b ? String(b.deaths) : '—'],
          ];
          rows.forEach(([k, v], r) => {
            const yy = 206 + r * 30;
            text(g, k, 26, yy, { font: font('brush', 18) });
            text(g, v, w - 26, yy, { font: font('mono', 16, 'bold'), align: 'right' });
          });
          const done = sel < (prog().unlocked || 0);
          const all = bankedCount(app, sel) >= inf.total && inf.total > 0;
          const clean = !!b && b.deaths === 0;
          stamp(g, 70, 340, RESULTS.stamps[0], PAL.ember.dark, done, 1, -0.2);
          stamp(g, 160, 344, RESULTS.stamps[1], key === 'all' ? PAL.frost.dark : tri(key).dark, all, 1, 0.05);
          stamp(g, 250, 338, RESULTS.stamps[2], PAL.ink, clean, 1, 0.18);
        },
      });
      keyHint(ctx, ['←', '→'], '选择', 24, H - 22, { alpha: 0.65 });
      keyHint(ctx, ['Enter'], '进入', 150, H - 22, { alpha: 0.65 });
      keyHint(ctx, ['Esc'], '返回', W - 24, H - 22, { align: 'right', alpha: 0.65 });
    },
    key(k) {
      if (k === 'left' || k === 'up') { sel = (sel - 1 + n) % n; app.audio.ui('move'); }
      else if (k === 'right' || k === 'down') { sel = (sel + 1) % n; app.audio.ui('move'); }
      else if (k === 'confirm' || k === 'space' || k === 'e') enter(sel);
      else if (k === 'esc') { app.audio.ui('back'); app.go.title(); }
    },
    pointer(x, y, type) {
      let hit = -1;
      for (let i = 0; i < 4 && i < n; i++) {
        const ctx = app.renderer.ctx;
        ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.beginPath(); polyPath(ctx, atlas.polys[i]);
        if (ctx.isPointInPath(x, y)) hit = i;
        ctx.restore();
      }
      if (n > 4 && Math.hypot(x - atlas.junction[0], y - (atlas.junction[1] - 16)) < 26) hit = 4;
      if (hit < 0) return;
      if (type === 'move') sel = hit;
      if (type === 'down') { if (sel === hit) enter(hit); else { sel = hit; app.audio.ui('move'); } }
    },
  };
}

function bankedCount(app, i) {
  const inf = app.info[i];
  const banked = new Set(app.save.progress.banked || []);
  let c = 0;
  for (const id of inf.coinIds) if (banked.has(id)) c++;
  return c;
}

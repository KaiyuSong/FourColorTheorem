// Level-complete note pinned to the page: time / pigment / slips + three stamps (plan §5.4, §7.3).
import { PAL, font, tri, levelKey } from '../render/palette.js';
import { clamp, easeOut } from '../render/ink.js';
import { note, hmenu, createMenuState, text, stamp, fmtTime, keyHint } from './widgets.js';
import { RESULTS } from '../story/script.js';

const W = 960, H = 640;

/** @param {any} e levelComplete event */
export function createResults(app, e, play) {
  const st = app.state;
  const info = app.info[e.levelIndex] || { def: st.level.def || {} };
  const def = info.def || {};
  const key = levelKey(def, e.levelIndex);
  const stats = e.stats || st.stats;
  const allCoins = stats.coinsTotal > 0 ? stats.coinsCollected >= stats.coinsTotal : true;
  const clean = stats.deaths === 0;
  const stamps = [
    { label: RESULTS.stamps[0], on: true, color: PAL.ember.dark },
    { label: RESULTS.stamps[1], on: allCoins, color: key === 'all' ? PAL.frost.dark : tri(key).dark },
    { label: RESULTS.stamps[2], on: clean, color: PAL.ink },
  ];
  const last = e.levelIndex >= app.levels.length - 1;
  const hasRec = !!(app.dev && app.dev.recorder && app.dev.lastRecording);
  const items = () => {
    const it = [
      { label: last ? '合上地图册' : '下一页', sub: last ? 'Finish' : 'Next page', act: 'next' },
      { label: '地图册', sub: 'Atlas', act: 'atlas' },
    ];
    if (hasRec) it.push({ label: '下载回放', sub: 'Download replay', act: 'rec' });
    return it;
  };
  const m = createMenuState(items);
  const bonus = app.session.bonusLevel === e.levelIndex;
  app.session.bonusLevel = -1;
  let t = 0;
  let stamped = 0;
  let done = false;

  function act(a) {
    if (done) return;
    app.audio.ui('confirm');
    if (a === 'rec') { app.dev.downloadLast(); return; }
    done = true;
    app.scenes.pop();
    if (a === 'atlas') { app.go.select({ justColored: e.levelIndex }); return; } // the atlas is a fresh entry point
    app.call('advanceLevel'); // last page → victory event → ending
  }

  return {
    name: 'results',
    wantsSim: false,
    opaque: false,
    animBelow: true,
    enter() { app.audio.duck(true); },
    exit() { app.audio.duck(false); },
    update(dt) {
      t += dt;
      const due = Math.floor((t - 0.5) / 0.28) + 1;
      while (stamped < Math.min(3, due)) {
        if (stamps[stamped].on) app.audio.ui('stamp');
        stamped++;
      }
    },
    render(ctx) {
      const a = easeOut(clamp(t / 0.35, 0, 1));
      const y = 70 + (1 - a) * -40;
      ctx.save();
      ctx.globalAlpha = a;
      note(ctx, W / 2 - 230, y, 460, 470, {
        rot: 0.012, seed: 9, pinColor: key === 'all' ? PAL.wheat.main : tri(key).main,
        draw: (g, w) => {
          text(g, RESULTS.heading(def.name || ''), w / 2, 66, { font: font('brush', 32), align: 'center' });
          text(g, RESULTS.headingEn(def.nameEn || ''), w / 2, 90, { font: font('en', 14, 'italic'), align: 'center', color: PAL.ink2 });
          const rows = [
            ['时间', 'Time', fmtTime(stats.frames)],
            ['色晶', 'Pigment', `${stats.coinsCollected} / ${stats.coinsTotal}`],
            ['失误', 'Slips', String(stats.deaths)],
          ];
          rows.forEach(([zh, en, v], i) => {
            const yy = 134 + i * 34;
            text(g, zh, 70, yy, { font: font('brush', 20) });
            text(g, en, 116, yy, { font: font('en', 12, 'italic'), color: PAL.ink2 });
            g.save(); g.setLineDash([2, 4]); g.strokeStyle = PAL.pencil; g.beginPath(); g.moveTo(180, yy - 5); g.lineTo(300, yy - 5); g.stroke(); g.restore();
            text(g, v, w - 70, yy, { font: font('mono', 19, 'bold'), align: 'right' });
          });
          if (bonus && t > 1.4) {
            text(g, RESULTS.bonus, w / 2, 362, { font: font('brush', 19), align: 'center', color: PAL.ember.dark, alpha: clamp((t - 1.4) / 0.3, 0, 1) });
          }
          stamps.forEach((s, i) => {
            const st0 = 0.5 + i * 0.28;
            const on = s.on && t >= st0;
            stamp(g, 110 + i * 120, 290, s.label, s.color, on, on ? clamp((t - st0) / 0.18, 0, 1) : 1, -0.18 + i * 0.12);
          });
        },
      });
      ctx.restore();
      if (t > 0.4) m.rects = hmenu(ctx, items(), W / 2, 470, m.sel, t, { size: 24 });
      keyHint(ctx, ['Enter'], '继续', W / 2, H - 34, { align: 'center', alpha: 0.85, bg: true });
    },
    key(k) {
      if (t < 0.4) return;
      if (k === 'up' || k === 'left') { m.move(-1); app.audio.ui('move'); }
      else if (k === 'down' || k === 'right') { m.move(1); app.audio.ui('move'); }
      else if (k === 'confirm' || k === 'space' || k === 'e') act(items()[m.sel].act);
    },
    pointer(x, y, type) {
      const i = m.hit(x, y);
      if (i < 0) return;
      if (type === 'move') m.sel = i;
      if (type === 'down') { m.sel = i; act(items()[i].act); }
    },
  };
}

// Title: the name is written stroke by stroke, four color blots bloom (plan §5.4).
import { PAL, font, rgba } from '../render/palette.js';
import { clamp, easeOut } from '../render/ink.js';
import { drawNib } from '../render/sprites.js';
import { text, menu, createMenuState, inkReveal, keyHint, colorBlot } from './widgets.js';
import { TITLE } from '../story/script.js';

const W = 960, H = 640;

export function createTitle(app) {
  let t = 0;
  const canContinue = () => {
    const p = app.save.progress;
    return (p.unlocked || 0) > 0 || (p.banked && p.banked.length > 0);
  };
  const items = () => [
    { label: TITLE.menu.start, sub: 'New journey', act: 'start' },
    { label: TITLE.menu.cont, sub: 'Continue', act: 'continue', disabled: !canContinue() },
    { label: TITLE.menu.select, sub: 'Atlas', act: 'select' },
    { label: app.audio.muted ? `${TITLE.menu.unmute}：关` : `${TITLE.menu.unmute}：开`, sub: 'Sound (M)', act: 'mute' },
  ];
  const m = createMenuState(items);
  // Nib strolls along the ruled line under the menu
  let nibX = 120, nibDir = 1, walk = 0;

  function act(a) {
    app.audio.ui('confirm');
    if (a === 'start') {
      if (!app.save.seenIntro) app.go.story(() => app.go.play(0, 'select'));
      else app.go.play(0, 'select');
    } else if (a === 'continue') {
      const n = app.levels.length;
      app.go.play(Math.min(app.save.progress.unlocked || 0, n - 1), 'select');
    } else if (a === 'select') app.go.select();
    else if (a === 'mute') app.toggleMute();
  }

  return {
    name: 'title',
    wantsSim: false,
    enter() { t = 0; m.sel = canContinue() ? 1 : 0; app.audio.music('title'); },
    update(dt) {
      t += dt;
      const speed = 46;
      nibX += nibDir * speed * dt;
      walk += speed * dt;
      if (nibX > 840) nibDir = -1;
      if (nibX < 120) nibDir = 1;
    },
    render(ctx) {
      app.renderer.drawPage(0.7);
      // blots
      const b = (d, k) => clamp((t - d) / 2.5, 0, 1);
      colorBlot(ctx, 220, 150, 120 * easeOut(b(0.2)), 'moss', t, 1);
      colorBlot(ctx, 760, 130, 110 * easeOut(b(0.6)), 'frost', t, 2);
      colorBlot(ctx, 170, 500, 100 * easeOut(b(1.0)), 'wheat', t, 3);
      colorBlot(ctx, 800, 500, 118 * easeOut(b(1.4)), 'ember', t, 4);

      // title written stroke by stroke
      const zh = TITLE.zh;
      ctx.save();
      ctx.font = font('brush', 108);
      const total = ctx.measureText(zh).width;
      ctx.restore();
      let x = W / 2 - total / 2;
      for (let i = 0; i < zh.length; i++) {
        ctx.save(); ctx.font = font('brush', 108); const w = ctx.measureText(zh[i]).width; ctx.restore();
        const p = clamp((t - 0.2 - i * 0.38) / 0.45, 0, 1);
        inkReveal(ctx, zh[i], x, 200, 108, p, { outline: 6, outlineColor: rgba(PAL.paper.light, 0.6) });
        x += w;
      }
      // ink underline flourish
      const ul = clamp((t - 1.9) / 0.5, 0, 1);
      if (ul > 0) {
        ctx.save();
        ctx.strokeStyle = PAL.ink; ctx.lineWidth = 3; ctx.lineCap = 'round';
        ctx.beginPath();
        const x0 = W / 2 - total / 2, x1 = x0 + total * ul;
        ctx.moveTo(x0, 224); ctx.quadraticCurveTo((x0 + x1) / 2, 230, x1, 222);
        ctx.stroke();
        ctx.restore();
      }
      const sa = clamp((t - 1.8) / 0.6, 0, 1);
      text(ctx, TITLE.en, W / 2, 258, { font: font('en', 26, 'italic'), align: 'center', color: PAL.ink2, alpha: sa });
      text(ctx, TITLE.tagline, W / 2, 288, { font: font('brush', 17), align: 'center', color: PAL.ink2, alpha: sa * 0.85 });

      const ma = clamp((t - 1.2) / 0.5, 0, 1);
      ctx.save();
      ctx.globalAlpha = ma;
      m.rects = menu(ctx, items(), W / 2, 356, m.sel, t, { gap: 50, size: 27 });
      ctx.restore();

      // ruled line + strolling Nib
      ctx.save();
      ctx.strokeStyle = rgba(PAL.ink, 0.45); ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(90, 590); ctx.lineTo(870, 590); ctx.stroke();
      ctx.restore();
      drawNib(ctx, { x: nibX, y: 590, facing: nibDir, anim: 'walk', animT: 0, walkDist: walk, climbDist: 0, vx: 46 * nibDir, vy: 0, time: t, scarf: PAL.moss.main, boil: app.save.settings.reducedMotion ? -1 : Math.floor(t * 10) });
      keyHint(ctx, ['↑', '↓'], '选择', 24, H - 22, { alpha: 0.6 * ma });
      keyHint(ctx, ['Enter'], '确认', 150, H - 22, { alpha: 0.6 * ma });
      if (!app.audio.unlocked) text(ctx, TITLE.pressKey, W - 24, H - 18, { font: font('ui', 12), align: 'right', color: PAL.ink2, alpha: 0.5 + 0.3 * Math.sin(t * 3) });
    },
    key(k) {
      if (t < 2.6) t = 2.6; // a key finishes the intro animation — and still does its job
      if (k === 'up' || k === 'left') { m.move(-1); app.audio.ui('move'); }
      else if (k === 'down' || k === 'right') { m.move(1); app.audio.ui('move'); }
      else if (k === 'confirm' || k === 'space' || k === 'e') act(items()[m.sel].act);
    },
    pointer(x, y, type) {
      const i = m.hit(x, y);
      if (i < 0 || items()[i].disabled) return;
      if (type === 'move' && m.sel !== i) { m.sel = i; }
      if (type === 'down') { if (t < 2.6) t = 2.6; m.sel = i; act(items()[i].act); }
    },
  };
}

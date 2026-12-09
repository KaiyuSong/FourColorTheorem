// Pause overlay: 「合上一会儿」 (plan §5.4).
import { PAL, font } from '../render/palette.js';
import { note, menu, createMenuState, text, veil, keyHint } from './widgets.js';
import { PAUSE } from '../story/script.js';

const W = 960, H = 640;

export function createPause(app, play) {
  const items = () => [
    { label: '继续', sub: 'Resume', act: 'resume' },
    { label: '重开本关', sub: 'Restart page', act: 'restart' },
    { label: '选关', sub: 'Atlas', act: 'select' },
    { label: app.audio.muted ? '声音：关' : '声音：开', sub: 'Sound (M)', act: 'mute' },
    { label: app.save.settings.reducedMotion ? '减少动效：开' : '减少动效：关', sub: 'Reduced motion', act: 'motion' },
  ];
  const m = createMenuState(items);
  let t = 0;

  function act(a) {
    app.audio.ui('confirm');
    if (a === 'resume') app.scenes.pop();
    else if (a === 'restart') { app.scenes.pop(); app.call('restartLevel'); }
    else if (a === 'select') app.go.select();
    else if (a === 'mute') app.toggleMute();
    else if (a === 'motion') app.setReduced(!app.save.settings.reducedMotion);
  }

  return {
    name: 'pause',
    wantsSim: false,
    opaque: false,
    enter() { app.audio.duck(true); },
    exit() { app.audio.duck(false); },
    update(dt) { t += dt; },
    render(ctx) {
      veil(ctx, 0.55);
      note(ctx, W / 2 - 170, 96, 340, 430, {
        rot: -0.01, seed: 4,
        draw: (g) => {
          text(g, PAUSE.title, 170, 70, { font: font('brush', 38), align: 'center' });
          text(g, 'Paused', 170, 92, { font: font('en', 13, 'italic'), align: 'center', color: PAL.ink2 });
        },
      });
      m.rects = menu(ctx, items(), W / 2, 230, m.sel, t, { gap: 56, size: 26 });
      keyHint(ctx, ['Esc'], '继续', W / 2, H - 70, { align: 'center' });
    },
    key(k) {
      if (k === 'up' || k === 'left') { m.move(-1); app.audio.ui('move'); }
      else if (k === 'down' || k === 'right') { m.move(1); app.audio.ui('move'); }
      else if (k === 'confirm' || k === 'space' || k === 'e') act(items()[m.sel].act);
      else if (k === 'esc' || k === 'p') { app.audio.ui('back'); app.scenes.pop(); }
    },
    pointer(x, y, type) {
      const i = m.hit(x, y);
      if (i < 0) return;
      if (type === 'move' && m.sel !== i) { m.sel = i; }
      if (type === 'down') { m.sel = i; act(items()[i].act); }
    },
  };
}

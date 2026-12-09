// The play scene: world + HUD + title card + one-time hints + level-complete / game-over flow.
import { TILE, TILE_KIND } from '../core/index.js';
import { PAL, font, rgba, tri, levelKey } from '../render/palette.js';
import { clamp, easeOut } from '../render/ink.js';
import { tornEdge } from '../render/paper.js';
import { text } from './widgets.js';
import { HINTS, RESULTS } from '../story/script.js';
import { createPause } from './pause.js';
import { createResults } from './results.js';
import { createGameOver } from './gameOver.js';

const W = 960, H = 640;

/** @param {any} app */
export function createPlay(app) {
  let card = null;     // {def, index, t, dur, fall}
  let hint = null;     // {text, t}
  let complete = null; // {e, t}
  let overT = -1;
  let quickNote = -1;

  function showCard(entry) {
    const st = app.state;
    card = { def: st.level.def || {}, index: st.levelIndex, t: 0, dur: entry === 'fall' ? 1.4 : 1.8, fall: entry === 'fall' };
  }
  function showHint(id) {
    if (app.session.hints.has(id)) return;
    app.session.hints.add(id);
    hint = { text: HINTS[id], t: 0 };
  }

  const scene = {
    name: 'play',
    wantsSim: true,
    enter() {
      app.audio.music('level' + app.state.levelIndex);
      app.renderer.sync(app.state);
      app.renderer.resetLevelVisuals(app.state);
    },
    resume() {
      app.audio.duck(false);
    },
    update(dt, isTop) {
      const st = app.state;
      const animate = isTop || (app.scenes.top && app.scenes.top.animBelow);
      if (!animate) return; // paused / overlaid: the world clock, fx and particles all hold still
      app.renderer.tick(dt);
      app.renderer.update(dt, st);
      app.hud.update(dt);
      if (card) { card.t += dt; if (card.t > card.dur) card = null; }
      if (hint) { hint.t += dt; if (hint.t > 2.5) hint = null; }
      if (quickNote >= 0) { quickNote += dt; if (quickNote > 1.6) quickNote = -1; }
      if (!isTop) return;

      // proximity hints
      if (st.phase === 'playing' && !hint) {
        const p = st.player;
        const cx = p.x + 8, fy = p.y + 28;
        for (const d of st.doors) {
          if (Math.abs(d.tx * TILE + 16 - cx) < 64 && Math.abs(d.ty * TILE + 32 - fy) < 20) { showHint('door'); break; }
        }
        if (!hint) {
          const lv = st.level;
          const tx = Math.floor(cx / TILE), ty = Math.floor((fy - 4) / TILE);
          for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
            const x = tx + dx, y = ty + dy;
            if (x >= 0 && y >= 0 && x < lv.width && y < lv.height && lv.kind[y * lv.width + x] === TILE_KIND.LADDER) showHint('ladder');
          }
        }
      }

      if (complete) {
        complete.t += dt;
        if (complete.e.quick) {
          if (complete.t >= 0.6) { complete = null; app.call('advanceLevel'); }
        } else if (complete.t >= 1.0) {
          const e = complete.e;
          complete = null;
          app.scenes.push(createResults(app, e, scene));
        }
      }
      if (overT >= 0) {
        overT += dt;
        if (overT > 0.9) { overT = -1; app.scenes.push(createGameOver(app)); }
      }
    },
    render(ctx, alpha, isTop) {
      const st = app.state;
      const top = app.scenes.top;
      // entities only move in 'playing'; elsewhere prevX===x is stale, so pin interpolation (no jitter)
      const live = (isTop || (top && top.animBelow)) && st.phase === 'playing';
      app.renderer.drawWorld(st, live ? alpha : 1);
      if (!top || top === scene || top.showHud) app.hud.draw(ctx, st, app.renderer.time);
      if (card) drawCard(ctx, card);
      if (quickNote >= 0) {
        const a = quickNote < 0.2 ? quickNote / 0.2 : quickNote > 1.2 ? 1 - (quickNote - 1.2) / 0.4 : 1;
        text(ctx, RESULTS.quick, W / 2, H / 2 + 6, { font: font('brush', 26), align: 'center', alpha: clamp(a, 0, 1) });
      }
      if (hint && isTop) {
        const a = hint.t < 0.25 ? hint.t / 0.25 : hint.t > 2.1 ? 1 - (hint.t - 2.1) / 0.4 : 1;
        ctx.save();
        ctx.globalAlpha = clamp(a, 0, 1);
        ctx.font = font('brush', 19);
        const w = ctx.measureText(hint.text).width + 36;
        ctx.fillStyle = rgba(PAL.paper.light, 0.82);
        ctx.beginPath(); ctx.moveTo(W / 2 - w / 2, H - 50); ctx.lineTo(W / 2 + w / 2, H - 52); ctx.lineTo(W / 2 + w / 2 - 4, H - 16); ctx.lineTo(W / 2 - w / 2 + 3, H - 14); ctx.closePath(); ctx.fill();
        text(ctx, hint.text, W / 2, H - 26, { font: font('brush', 19), align: 'center', color: '#6B655A' });
        ctx.restore();
      }
    },
    key(k) {
      const st = app.state;
      if (k === 'c' && !st.debug) return;
      if (card && card.t > 0.3 && card.t < card.dur - 0.35) card.t = card.dur - 0.35; // any key skips the title card
      if (k === 'esc' || k === 'p') {
        if (st.phase === 'playing' || st.phase === 'dying' || st.phase === 'transition') app.scenes.push(createPause(app, scene));
      } else if (k === 'r') {
        if (st.phase === 'playing' || st.phase === 'dying') { app.call('restartLevel'); app.audio.ui('page'); }
      } else if (k === 'c') {
        if (st.debug) app.call('debugSkip');
      }
    },
    event(e) {
      const st = app.state;
      app.hud.event(e);
      switch (e.type) {
        case 'levelStart':
          complete = null;
          overT = -1;
          if (e.entry !== 'start') quickNote = -1; // keep the quick-return note across the auto-advance
          if (e.entry !== 'restart' && e.entry !== 'fall') showCard(e.entry);
          // only a real return to a previous page (quickReturn) gets the card + one-time hint; L1 self-fall stays quiet
          if (e.entry === 'fall' && st.quickReturn) { showCard('fall'); showHint('fall'); }
          app.audio.music('level' + st.levelIndex);
          break;
        case 'fall': {
          const to = app.info[e.to];
          app.renderer.beginFallSlide(e.to === e.from ? '' : `↓ ${to ? to.name : ''}`);
          hint = null;
          break;
        }
        case 'respawn':
          if (app.session.deaths === 1) showHint('death');
          break;
        case 'death':
          app.session.deaths = (app.session.deaths || 0) + 1;
          break;
        case 'levelComplete':
          complete = { e, t: 0 };
          if (e.quick) quickNote = 0;
          if (!e.quick) app.persist();
          break;
        case 'checkpoint':
          app.persist();
          break;
        case 'gameOver':
          overT = 0;
          break;
        case 'victory':
          app.persist();
          app.go.ending();
          break;
        default: break;
      }
    },
    pointer(x, y, type) {
      // clicking the HUD corner pauses
      if (type === 'down' && y < 40 && x > W - 40) scene.key('esc');
    },
    showCard,
  };
  return scene;
}

function drawCard(ctx, c) {
  const t = c.t, dur = c.dur;
  const a = t < 0.3 ? easeOut(t / 0.3) : t > dur - 0.35 ? clamp((dur - t) / 0.35, 0, 1) : 1;
  const def = c.def;
  const key = levelKey(def, c.index);
  const color = key === 'all' ? PAL.ink : tri(key).dark;
  ctx.save();
  ctx.globalAlpha = a;
  const y0 = c.fall ? 210 : 200, h = c.fall ? 120 : 190;
  // paper band with torn edges
  ctx.fillStyle = 'rgba(30,24,18,0.12)';
  ctx.beginPath(); ctx.moveTo(0, y0 + 4); ctx.lineTo(W, y0 + 2); ctx.lineTo(W, y0 + h + 4); tornEdge(ctx, 0, W, y0 + h + 4, 8, 4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = rgba(PAL.paper.light, 0.93);
  ctx.beginPath(); ctx.moveTo(0, y0); ctx.lineTo(W, y0 - 2); ctx.lineTo(W, y0 + h); tornEdge(ctx, 0, W, y0 + h, 8, 4); ctx.closePath(); ctx.fill();
  // brush swash in the level color
  ctx.globalAlpha = a * 0.35;
  ctx.fillStyle = key === 'all' ? PAL.wheat.light : tri(key).light;
  const sw = 420 * easeOut(clamp(t / 0.5, 0, 1));
  ctx.beginPath(); ctx.ellipse(W / 2, y0 + (c.fall ? 60 : 82), sw / 2, 34, -0.02, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = a;
  const cx = W / 2;
  if (c.fall) {
    text(ctx, '回到上一页', cx, y0 + 40, { font: font('ui', 14), align: 'center', color: PAL.ink2 });
    text(ctx, def.name || '', cx, y0 + 84, { font: font('brush', 44), align: 'center', color });
  } else {
    text(ctx, `第 ${c.index + 1} 页`, cx, y0 + 34, { font: font('ui', 14), align: 'center', color: PAL.ink2 });
    text(ctx, def.name || '', cx, y0 + 92, { font: font('brush', 56), align: 'center', color });
    text(ctx, def.nameEn || '', cx, y0 + 116, { font: font('en', 16, 'italic'), align: 'center', color: PAL.ink2 });
    text(ctx, def.note || '', cx, y0 + 150, { font: font('brush', 21), align: 'center', color: PAL.ink });
    text(ctx, def.noteEn || '', cx, y0 + 172, { font: font('en', 13, 'italic'), align: 'center', color: PAL.ink2 });
  }
  ctx.restore();
}

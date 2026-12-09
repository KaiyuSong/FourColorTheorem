// Boot, scene wiring and the fixed-timestep loop with render interpolation (plan §5.1).
import { createInput, NO_INPUT } from './input.js';
import { loadSave, writeSave } from './save.js';
import { parseDevParams, fetchReplay, createRecorder, downloadJSON, drawDebug } from './dev.js';
import { createAudio } from '../audio/audio.js';

const DT = 1 / 60;

function fatal(msg, err) {
  console.error(msg, err || '');
  const el = document.getElementById('boot-msg');
  if (el) { el.textContent = msg; el.style.display = 'block'; }
}

async function boot() {
  const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('game'));
  let core, levels, R, UI;
  try {
    core = await import('../core/index.js');
    levels = (await import('../levels/index.js')).default;
    R = await import('../render/renderer.js');
    const [scenes, play, title, story, select, ending, hud, palette] = await Promise.all([
      import('../ui/scenes.js'), import('../ui/play.js'), import('../ui/title.js'), import('../ui/story.js'),
      import('../ui/levelSelect.js'), import('../ui/ending.js'), import('../ui/hud.js'), import('../render/palette.js'),
    ]);
    UI = { scenes, play, title, story, select, ending, hud, palette };
  } catch (err) {
    fatal('游戏模块加载失败 —— 请用 `npm start` 启动本地服务后访问 http://127.0.0.1:5173/ 。 (Failed to load game modules.)', err);
    return;
  }
  if (!Array.isArray(levels) || !levels.length) { fatal('没有找到关卡数据 (src/levels/index.js)。'); return; }

  const dev = parseDevParams(location.search);
  const save = loadSave();
  const audio = createAudio({ muted: save.settings.muted });
  const renderer = R.createRenderer(canvas);
  renderer.setReduced(save.settings.reducedMotion);
  let clearHeld = null;
  const scenes = UI.scenes.createScenes(renderer, () => { if (clearHeld) clearHeld(); });
  const hud = UI.hud.createHud();
  document.body.classList.add('ready');

  // static per-level info (names come only from src/levels/*)
  const info = levels.map((def, i) => {
    let coins = [];
    try { coins = core.parseLevel(def).spawns.coins; } catch (err) { console.warn('[levels] parse failed', i, err); }
    return {
      def, key: UI.palette.levelKey(def, i), name: def.name || `第 ${i + 1} 页`, nameEn: def.nameEn || '',
      coinIds: coins.map((c) => `L${i + 1}:c${c.tx},${c.ty}`), total: coins.length,
    };
  });

  let replayDriver = null, replayName = '', replayMsg = '', replaySession = false;
  function stopReplay(why) {
    if (!replayDriver) return;
    replayDriver = null;
    replayMsg = why === 'done' ? `回放完成：${replayName}` : '';
    if (clearHeld) clearHeld();
  }
  const bus = { listeners: [], on(fn) { this.listeners.push(fn); }, emit(e) { for (const fn of this.listeners) fn(e); } };

  const app = {
    core, levels, info, renderer, audio, scenes, hud, bus, save,
    state: null,
    session: { hints: new Set(), deaths: 0, bonusLevel: -1 },
    dev: null,
    flush() {
      for (const e of core.drainEvents(app.state)) bus.emit(e);
    },
    /** Call a core API that mutates state, then dispatch its events. */
    call(name, ...args) {
      if (name === 'restartLevel' || name === 'gotoLevel' || name === 'continueAfterGameOver') stopReplay('manual');
      core[name](app.state, ...args);
      app.flush();
    },
    persist() {
      if (replaySession) return; // a replay session never touches the player's save
      try { save.progress = core.getProgress(app.state); } catch (err) { console.warn('[save] getProgress failed', err); }
      writeSave(save);
    },
    writeSave() { if (!replaySession) writeSave(save); },
    toggleMute() {
      save.settings.muted = audio.toggleMute();
      app.writeSave();
    },
    setReduced(v) {
      save.settings.reducedMotion = !!v;
      renderer.setReduced(!!v);
      app.writeSave();
    },
    go: {
      title() { stopReplay('manual'); scenes.set(UI.title.createTitle(app)); },
      story(next) { scenes.set(UI.story.createStory(app, next)); },
      select(opts) { stopReplay('manual'); scenes.set(UI.select.createLevelSelect(app, opts)); },
      play(i, entry = 'select') {
        stopReplay('manual');
        core.gotoLevel(app.state, i, entry);
        scenes.set(UI.play.createPlay(app));
        app.flush();
      },
      ending() { scenes.set(UI.ending.createEnding(app)); },
    },
  };

  // game state
  app.state = core.createGame(levels, { debug: dev.debug, progress: save.progress });
  core.drainEvents(app.state); // the initial levelStart is re-issued when a level is actually entered
  renderer.setLevelDefs(levels);

  // dev: recorder / replay
  const recorder = dev.record ? createRecorder() : null;
  app.dev = {
    recorder,
    lastRecording: null,
    downloadLast() {
      if (app.dev.lastRecording) downloadJSON(app.dev.lastRecording, `level${app.dev.lastRecording.level}-rec.json`);
    },
  };
  function exportRecording(reason) {
    if (!recorder || !recorder.active) return;
    const json = recorder.finish(reason);
    app.dev.lastRecording = json;
    console.log('[record] replay JSON:\n' + JSON.stringify(json));
    if (reason === 'F9') app.dev.downloadLast();
  }

  // event fan-out
  bus.on((e) => renderer.onEvent(e, app.state));
  bus.on((e) => audio.event(e));
  bus.on((e) => scenes.event(e));
  bus.on((e) => {
    if (e.type === 'extraLife') app.session.bonusLevel = app.state.levelIndex;
    if (e.type === 'levelComplete' || e.type === 'victory' || e.type === 'gameOver') stopReplay('done');
    if (recorder) {
      if (e.type === 'levelStart') recorder.start(e.levelIndex ?? app.state.levelIndex, e.entry);
      if (e.type === 'levelComplete') exportRecording('recorded in browser (?record=1)');
    }
  });

  // input
  const input = createInput(window, (name) => {
    if (name === 'c' && !dev.debug) return; // AC-9: C has no effect at all outside ?debug=1
    audio.unlock();
    if (name === 'm') { app.toggleMute(); return; }
    if (name === 'f9') { exportRecording('F9'); return; }
    scenes.key(name);
  });
  clearHeld = input.clear;
  const toLogical = (ev) => renderer.toLogical(ev.clientX, ev.clientY);
  canvas.addEventListener('pointerdown', (ev) => { audio.unlock(); const [x, y] = toLogical(ev); scenes.pointer(x, y, 'down'); });
  canvas.addEventListener('pointermove', (ev) => { const [x, y] = toLogical(ev); scenes.pointer(x, y, 'move'); });

  // focus loss → auto-pause + suspend audio
  const onBlur = () => {
    input.clear();
    audio.suspend();
    const top = scenes.top;
    if (top && top.name === 'play' && app.state.phase !== 'gameOver' && app.state.phase !== 'victory') top.key('esc');
  };
  window.addEventListener('blur', onBlur);
  document.addEventListener('visibilitychange', () => { if (document.hidden) onBlur(); else audio.resume(); });
  window.addEventListener('focus', () => audio.resume());
  window.addEventListener('resize', () => renderer.resize());

  // start
  if (dev.replay) {
    const r = await fetchReplay(dev.replay);
    if (r.ok && r.data) {
      try {
        const rp = r.data;
        const idx = Math.max(0, (rp.level || 1) - 1);
        app.state = core.createGame(levels, { debug: dev.debug, startLevel: idx });
        if (rp.entry === 'fall') core.gotoLevel(app.state, idx, 'fall');
        replayDriver = core.createReplayDriver(rp);
        replaySession = true;
        replayName = dev.replay;
        scenes.set(UI.play.createPlay(app), { turn: false });
        app.flush();
        const top = scenes.top;
        if (top && top.showCard) top.showCard('start');
      } catch (err) {
        console.error('[replay] failed to start', err);
        replayMsg = '回放启动失败';
        app.go.title();
      }
    } else {
      replayMsg = '回放仅在 npm start 下可用';
      console.warn('[replay]', r.error);
      app.go.title();
    }
  } else {
    if (dev.badReplayName) replayMsg = '回放名只允许 [a-z0-9-]';
    scenes.set(UI.title.createTitle(app), { turn: false });
  }

  // fixed-step loop
  let acc = 0, last = performance.now();
  let fps = 60, fpsAcc = 0, fpsN = 0, errStreak = 0;
  function frame(now) {
    const elapsed = (now - last) / 1000;
    acc += Math.min(0.25, elapsed);
    last = now;
    fpsAcc += elapsed; fpsN++;
    if (fpsAcc >= 0.5) { fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; }
    let n = 0;
    try {
      while (acc >= DT && n < 5) {
        if (scenes.wantsSim()) {
          let inp;
          if (replayDriver) {
            inp = replayDriver.nextInput(app.state);
            if (!inp) {
              if (replayDriver.error) console.warn('[replay]', replayDriver.error);
              replayMsg = replayDriver.error ? `回放结束：${replayDriver.error}` : '';
              replayDriver = null;
              inp = NO_INPUT;
            }
          } else inp = input.snapshot();
          if (recorder) recorder.push(inp);
          core.step(app.state, inp);
          app.flush();
        }
        renderer.tickUi(DT);
        scenes.update(DT);
        acc -= DT;
        n++;
      }
      if (n === 5) acc = 0;
      renderer.begin();
      scenes.render(renderer.ctx, acc / DT);
      renderer.fx.drawTurn(renderer.ctx);
      const ctx = renderer.ctx;
      if (dev.debug && scenes.top && scenes.top.name === 'play') {
        drawDebug(ctx, app.state, renderer.camera.at(acc / DT), fps, replayDriver ? `replay ${replayName} step ${replayDriver.stepIndex}` : '');
      }
      if (replayDriver || replayMsg || (recorder && recorder.active)) {
        ctx.save();
        ctx.font = '12px "Segoe UI",system-ui,sans-serif';
        ctx.fillStyle = 'rgba(43,42,51,0.75)';
        const msg = replayDriver ? `▶ 回放 ${replayName} · 第 ${replayDriver.stepIndex + 1} 步` : replayMsg || '● 录制中（F9 导出）';
        ctx.fillText(msg, 12, 628 - (dev.debug ? 44 : 0));
        ctx.restore();
      }
      errStreak = 0;
    } catch (err) {
      if (errStreak++ < 3) console.error(err);
      if (errStreak > 120) { fatal('运行时错误：' + (err && err.message || err)); return; }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.__fct2 = app; // handy for manual smoke tests in DevTools
}

boot();

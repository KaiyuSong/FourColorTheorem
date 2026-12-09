// World renderer: canvas scaling, layer caches, entity drawing and event-driven visuals.
import { TILE, parseLevel } from '../core/index.js';
import { PAL, tri, rgba, levelKey, REGION_KEYS, LEVEL_KEYS } from './palette.js';
import { clamp, lerp, easeIn, easeOut, hash } from './ink.js';
import { VIEW_W, VIEW_H, buildPaper, buildDoodles, buildWashes, drawGrid } from './paper.js';
import { buildTileLayer, buildDecor, regionBelow } from './tiles.js';
import { drawNib, drawEraser, drawCoin, drawFire, drawDoor, drawFlag, drawPennant, drawWheat, drawSprout } from './sprites.js';
import { createParticles } from './particles.js';
import { createCamera } from './camera.js';
import { createFx } from './fx.js';

export { VIEW_W, VIEW_H };

/** @param {HTMLCanvasElement} canvas */
export function createRenderer(canvas) {
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  const particles = createParticles(512);
  const camera = createCamera();
  const fx = createFx();

  let scale = 1, dpr = 1, pxScale = 1;
  let paper = null;
  let reduced = false;
  let time = 0; // render clock (seconds), advances with update()

  /** Per-level caches */
  let L = null;
  // world-visual state
  let trail = [];
  let eraseMarks = [];
  let streaks = [];
  let respawnT = -1, dropT = -1, splatDone = false, flagBurst = -1, forceColored = false;
  let lastScarf = PAL.moss.main;
  let lastLevelIndex = -1;
  let levelDefs = [];
  const previews = new Map(); // levelIndex → cache (fall transition)

  function buildCache(level, index, colored, coins) {
    const key = levelKey(level.def, index);
    const C = {
      level, key, colored, dirty: false, index,
      pxW: level.width * TILE,
      tiles: buildTileLayer(level, key, colored, pxScale),
      tilesColored: null,
      doodles: buildDoodles(key, level.width * TILE, pxScale),
      washes: buildWashes(key, level.width * TILE, pxScale),
      decor: buildDecor(level, key),
      coinKeys: new Map(),
      flagCols: flagColumns(level),
    };
    (coins || []).forEach((c, i) => {
      C.coinKeys.set(c.id, key === 'all' ? (regionBelow(level, key, c.tx, c.ty) || REGION_KEYS[i % 4]) : key);
    });
    return C;
  }

  /** Static page (no entities) of level `to`, framed on where Nib will land. */
  function drawPreview(state) {
    const tr = state.transition;
    const to = tr.to;
    let P = previews.get(to);
    const wantColored = to < (state.unlocked || 0);
    if (!P || P.scale !== pxScale || P.colored !== wantColored) {
      let level = to === state.levelIndex ? state.level : null;
      if (!level && levelDefs[to]) { try { level = parseLevel(levelDefs[to]); } catch { level = null; } }
      if (!level) return false;
      P = buildCache(level, to, wantColored, null);
      P.scale = pxScale;
      previews.set(to, P);
    }
    const cell = tr.from !== tr.to ? (P.level.landing || P.level.start) : P.level.start;
    const camX = Math.round(camera.target(cell.tx * TILE + 16, P.pxW));
    ctx.drawImage(R.paperLayer().canvas, 0, 0, VIEW_W, VIEW_H);
    blit(P.doodles, -camX * 0.3);
    blit(P.washes, -camX * 0.6);
    drawGrid(ctx, camX);
    ctx.save();
    ctx.translate(-camX, 0);
    drawLayerSlice(P.tiles, camX);
    for (const f of P.flagCols) drawFlag(ctx, f.x, f.top, f.bottom, P.key, time, 0);
    ctx.restore();
    return true;
  }

  const R = {
    ctx, canvas, particles, camera, fx,
    get scale() { return scale; },
    get pxScale() { return pxScale; },
    get time() { return time; },
    setReduced(v) { reduced = !!v; fx.setReduced(v); particles.setReduced(v); },

    /** Fit 960×640 into the window, letterboxed by the desk (CSS background). */
    resize() {
      const iw = window.innerWidth, ih = window.innerHeight;
      scale = Math.min(iw / VIEW_W, ih / VIEW_H);
      dpr = window.devicePixelRatio || 1;
      const cssW = Math.floor(VIEW_W * scale), cssH = Math.floor(VIEW_H * scale);
      canvas.style.width = cssW + 'px';
      canvas.style.height = cssH + 'px';
      canvas.style.left = Math.floor((iw - cssW) / 2) + 'px';
      canvas.style.top = Math.floor((ih - cssH) / 2) + 'px';
      canvas.width = Math.max(1, Math.round(cssW * dpr));
      canvas.height = Math.max(1, Math.round(cssH * dpr));
      pxScale = canvas.width / VIEW_W;
      paper = null;
      previews.clear();
      if (L) L.dirty = true;
    },

    /** Client (mouse) → logical coords. */
    toLogical(cx, cy) {
      const r = canvas.getBoundingClientRect();
      return [((cx - r.left) / r.width) * VIEW_W, ((cy - r.top) / r.height) * VIEW_H];
    },

    /** Start a frame: logical transform, clean page. */
    begin() {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(pxScale, 0, 0, pxScale, 0, 0);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    },

    paperLayer() {
      if (!paper) paper = buildPaper(pxScale);
      return paper;
    },

    /** Plain notebook page (menus etc.). */
    drawPage(gridAlpha = 1) {
      ctx.drawImage(R.paperLayer().canvas, 0, 0, VIEW_W, VIEW_H);
      if (gridAlpha > 0) drawGrid(ctx, 0, gridAlpha);
    },

    /** Copy of the current frame (device resolution) for transitions. */
    snapshot() {
      const c = document.createElement('canvas');
      c.width = canvas.width; c.height = canvas.height;
      c.getContext('2d').drawImage(canvas, 0, 0);
      return c;
    },

    /** Ensure caches for state.level. Colored-ness is decided on entry so the flood can reveal it. */
    sync(state) {
      const level = state.level;
      if (!L || L.level !== level || L.dirty) {
        const changed = !L || L.level !== level;
        const colored = changed ? state.levelIndex < (state.unlocked || 0) : L.colored;
        L = buildCache(level, state.levelIndex, colored, state.coins);
        if (changed) R.resetLevelVisuals(state);
      }
      return L;
    },

    /** Level defs so the fall transition can preview the page Nib lands on. */
    setLevelDefs(defs) { levelDefs = defs; previews.clear(); },

    resetLevelVisuals(state) {
      trail = []; eraseMarks = []; streaks = [];
      particles.clear();
      fx.clearFlood();
      forceColored = false; flagBurst = -1; splatDone = false;
      respawnT = -1; dropT = -1;
      fx.clearTransient();
      const p = state.player;
      camera.snap(p.x + 8, state.level.width * TILE);
      lastLevelIndex = state.levelIndex;
      lastScarf = tri(levelKey(state.level.def, state.levelIndex)).main;
      if (lastScarf === PAL.neutral.main) lastScarf = PAL.moss.main;
    },

    coloredLayer() {
      if (!L) return null;
      if (L.colored) return L.tiles;
      if (!L.tilesColored) L.tilesColored = buildTileLayer(L.level, L.key, true, pxScale);
      return L.tilesColored;
    },

    /** World clock + world fx. Only advanced while the world is animating (not when paused). */
    tick(dt) {
      time += dt;
      fx.update(dt);
    },
    /** Scene page-turn clock: runs in every scene. */
    tickUi(dt) { fx.updateTurn(dt); },


    update(dt, state, { follow = true } = {}) {
      if (!state || !state.level) { particles.update(dt); return; }
      R.sync(state);
      const p = state.player;
      const pxW = L.pxW;
      if (follow && state.phase !== 'transition') camera.update(dt, p.x + 8, pxW);
      else camera.prevX = camera.x;

      // wind for particles
      const w = state.wind;
      let windPush = 0;
      if (w) {
        if (w.phase === 'gust') windPush = 700 * w.dir;
        else if (w.phase === 'warn') windPush = 140 * w.dir * w.progress;
      }
      particles.update(dt, windPush);

      const frozen = state.phase === 'dying' || state.phase === 'transition';
      if (respawnT >= 0) { respawnT += dt; if (respawnT > 0.45) respawnT = -1; }
      if (dropT >= 0) {
        dropT += dt;
        if (dropT > 0.32) { dropT = -1; particles.dust(p.x + 8, p.y + 28, 12, 0); fx.shake(2); }
      }
      if (flagBurst >= 0) flagBurst = Math.min(1, flagBurst + dt * 1.5);

      // trail of the hero
      if (!frozen) {
        trail.push([p.x + 8, p.y + 16]);
        if (trail.length > 30) trail.shift();
      }
      // death splat once the rewind finishes
      if (p.anim === 'dying' && p.animT >= 26 && !splatDone) {
        splatDone = true;
        particles.inkSplat(p.x + 8, p.y + 6, p.y + 28);
      }
      if (state.phase !== 'playing') return;

      // eraser smudge trails
      for (const r of state.robots) {
        if (r.state === 'walk' && state.frame % 3 === 0) eraseMarks.push({ x: r.x + 11 - r.dir * 9, y: r.y + 24, a: 0 });
      }
      for (const m of eraseMarks) m.a += dt;
      eraseMarks = eraseMarks.filter((m) => m.a < 0.5);

      // ice braking / sliding chips + speed lines
      if (p.onIce && p.grounded && Math.abs(p.vx) > 40 && state.frame % 3 === 0) {
        if (p.anim === 'slide') particles.iceChips(p.x + 8, p.y + 28, 2, Math.sign(p.vx));
        if (Math.abs(p.vx) > 180) particles.speedLine(p.x + 8 - Math.sign(p.vx) * 10, p.y + 8 + Math.random() * 16, Math.sign(p.vx), Math.abs(p.vx) / 12);
      }

      // fire: warn sparks + on embers
      if (state.fire) {
        for (const f of state.fires) {
          const ph = state.fire[f.group];
          if (!ph) continue;
          const fx0 = f.tx * TILE + 16, fy0 = f.ty * TILE + 26;
          if (ph.phase === 'warn' && Math.random() < 0.05 + ph.progress * 0.25) particles.ember(fx0 + (Math.random() - 0.5) * 14, fy0);
          else if (ph.phase === 'on' && Math.random() < 0.12) particles.ember(fx0 + (Math.random() - 0.5) * 18, fy0 - 14);
          else if (ph.phase === 'off' && Math.random() < 0.015) particles.smoke(fx0, fy0 - 4);
        }
      }
      // ambient scraps (foreground, 1.15×); more and faster in gusts
      const gust = w && w.phase === 'gust';
      const rate = gust ? 0.5 : (w ? 0.05 : 0.015);
      if (Math.random() < rate) particles.scrap(camera.x * 1.15 + (gust ? -40 : Math.random() * 960), 60 + Math.random() * 540, gust ? 300 : 6);
      if (L.key === 'ember' && Math.random() < 0.04) particles.ember(camera.x + Math.random() * 960, 640);

      // wind streaks
      if (w) {
        if (w.phase === 'gust') {
          const ending = w.progress > 0.66;
          const n = ending ? 1 : 3;
          for (let i = 0; i < n; i++) streaks.push({ x: -320 + Math.random() * 120, y: 52 + Math.random() * 580, len: 150 + Math.random() * 190, v: 1700 + Math.random() * 800, a: 0.4 + Math.random() * 0.35, w: 1.5 + Math.random() * 1.3 });
        }
        for (const s of streaks) s.x += s.v * dt;
        streaks = streaks.filter((s) => s.x < 1200 && s.x > -400);
      }
    },

    /** Visual reactions to core events. */
    onEvent(e, state) {
      if (!state || !state.level) return;
      const p = state.player;
      switch (e.type) {
        case 'footstep':
          if (e.surface === 'ice') particles.iceChips(p.x + 8, p.y + 28, 2, Math.sign(p.vx));
          else particles.dust(p.x + 8 - p.facing * 3, p.y + 28, 2, -p.facing * 0.5);
          break;
        case 'land':
          particles.dust(p.x + 8, p.y + 28, Math.min(14, 4 + Math.floor((e.speed || 240) / 60)), 0);
          if ((e.speed || 0) > 420) fx.shake(1.5);
          break;
        case 'coin': {
          const key = L && L.coinKeys.get(e.id) || (L ? L.key : 'moss');
          particles.sparks(e.x, e.y, tri(key === 'all' ? 'wheat' : key).main, 4);
          break;
        }
        case 'checkpoint':
          particles.sparks(e.x, e.y - 10, PAL.wheat.main, 6);
          break;
        case 'doorEnter':
        case 'doorExit': {
          const d = state.doors.find((q) => q.id === e.doorId);
          if (d) for (let i = 0; i < 3; i++) particles.spawn('dust', d.tx * TILE + 16, d.ty * TILE + 10 + i * 6, { vx: (i - 1) * 30, vy: -10, life: 0.3, size: 1.5, color: PAL.paper.dark, drag: 3 });
          break;
        }
        case 'death': {
          splatDone = false;
          fx.shake(6);
          fx.flash(0.35);
          if (e.cause === 'robot') fx.smudge(p.x + 8 - camera.x, p.y + 14);
          break;
        }
        case 'respawn':
          particles.clearStains();
          respawnT = 0;
          trail = [];
          break;
        case 'levelStart': {
          // every (re)entry starts from a clean page: stains, trails, slide, smudge, flood
          const colored = state.levelIndex < (state.unlocked || 0);
          if (L && L.level === state.level && L.colored !== colored) L = null; // replaying a cleared page shows it colored
          if (!L || L.level !== state.level) R.sync(state); // rebuild (calls resetLevelVisuals)
          else R.resetLevelVisuals(state);
          if (e.entry === 'fall') dropT = 0;
          break;
        }
        case 'levelComplete': {
          const f = nearestFlag(L, p);
          const sx = f.x - camera.x, sy = f.y;
          const keys = L.key === 'all' ? ['moss', 'frost', 'wheat', 'ember'] : [L.key];
          fx.flood(sx, sy, keys, e.quick ? 0.6 : 0.9);
          particles.strokes(f.x, f.y, keys.map((k) => tri(k).main), e.quick ? 10 : 22);
          flagBurst = 0;
          forceColored = true;
          break;
        }
        default: break;
      }
    },

    /**
     * Draw the playing field.
     * @param {any} state @param {number} alpha interpolation
     */
    drawWorld(state, alpha, { hideHero = false } = {}) {
      const Lv = R.sync(state);
      const level = state.level;
      const camX = Math.round(camera.at(alpha) * pxScale) / pxScale;
      const [sx, sy] = fx.offset();
      const t = time;
      const frame = state.frame + alpha;

      if (state.phase === 'transition' && state.transition && drawPreview(state)) {
        fx.drawSlide(ctx);
        return camX;
      }
      ctx.save();
      ctx.translate(sx, sy);
      // backdrop layers
      ctx.drawImage(R.paperLayer().canvas, 0, 0, VIEW_W, VIEW_H);
      blit(Lv.doodles, -camX * 0.3);
      blit(Lv.washes, -camX * 0.6);
      drawGrid(ctx, camX);

      ctx.save();
      ctx.translate(-camX, 0);
      // tiles (+ watercolor flood reveals the colored layer)
      const viewL = camX, viewR = camX + VIEW_W;
      drawLayerSlice(Lv.tiles, viewL);
      if (forceColored && !Lv.colored) {
        const cl = R.coloredLayer();
        ctx.save();
        ctx.translate(camX, 0);
        ctx.beginPath();
        if (!fx.floodPath(ctx, 0.92)) ctx.rect(0, 0, VIEW_W, VIEW_H);
        ctx.translate(-camX, 0);
        ctx.clip();
        drawLayerSlice(cl, viewL);
        ctx.restore();
      }

      // eraser rub-marks on the ground
      for (const m of eraseMarks) {
        ctx.strokeStyle = `rgba(251,246,234,${(1 - m.a / 0.5) * 0.7})`;
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(m.x - 5, m.y + 1); ctx.lineTo(m.x + 5, m.y + 1); ctx.stroke();
      }

      // decor
      const w = state.wind;
      let lean = 0;
      if (w) {
        const dir = w.dir || 1;
        if (w.phase === 'warn') lean = dir * (0.3 + 0.55 * easeOut(w.progress * 1.3)) + Math.sin(t * 40) * 0.06 * w.progress;
        else if (w.phase === 'gust') lean = dir * (w.progress > 0.66 ? lerp(1.0, 0.35, (w.progress - 0.66) / 0.34) : lerp(0.85, 1.0, Math.min(1, w.progress * 6))) + Math.sin(t * 50) * 0.05;
        else lean = dir * 0.06;
      }
      for (const d of Lv.decor) {
        if (d.x < viewL - 20 || d.x > viewR + 20) continue;
        if (d.kind === 'pennant') drawPennant(ctx, d.x, d.y, lean, PAL[d.color].main, t, d.seed);
        else if (d.kind === 'wheat') drawWheat(ctx, d.x, d.y, lean * 0.8, t, d.seed);
        else drawSprout(ctx, d.x, d.y, t, d.seed);
      }

      // flags
      for (const f of Lv.flagCols) {
        drawFlag(ctx, f.x, f.top, f.bottom, Lv.key, t, flagBurst >= 0 ? flagBurst : 0);
      }

      // doors
      const p = state.player;
      const pcx = lerp(p.prevX, p.x, alpha) + 8, pcy = lerp(p.prevY, p.y, alpha) + 28;
      for (const d of state.doors) {
        const dx = d.tx * TILE + 16;
        if (dx < viewL - 40 || dx > viewR + 40) continue;
        const dist = Math.hypot(pcx - dx, (pcy - (d.ty * TILE + 32)) * 1.5);
        const open = clamp(1 - (dist - 16) / 48, 0, 1);
        let shiver = 0;
        for (const r of state.robots) if (Math.abs(r.x + 11 - dx) < 16 && Math.abs(r.y + 24 - (d.ty * TILE + 32)) < 8) shiver = 1;
        drawDoor(ctx, d.tx * TILE, d.ty * TILE, open, d.occupied, t, shiver);
      }

      // fire
      if (state.fire) {
        for (const f of state.fires) {
          const x = f.tx * TILE;
          if (x < viewL - 40 || x > viewR + 40) continue;
          drawFire(ctx, x, f.ty * TILE, state.fire[f.group], frame, f.tx * 3.1);
        }
      }

      // coins
      state.coins.forEach((c, i) => {
        if (c.collected && !c.banked) return;
        if (c.x < viewL - 20 || c.x > viewR + 20) return;
        drawCoin(ctx, c.x, c.y, Lv.coinKeys.get(c.id) || Lv.key, t, i * 1.7, c.banked);
      });

      // erasers
      for (const r of state.robots) {
        const rx = lerp(r.prevX ?? r.x, r.x, alpha), ry = lerp(r.prevY ?? r.y, r.y, alpha);
        if (rx < viewL - 40 || rx > viewR + 40) continue;
        drawEraser(ctx, rx + 11, ry + 24, r, frame);
      }

      // world particles (dust, stains, sparks)
      particles.draw(ctx, 0, 0);

      // hero
      if (!hideHero && state.phase !== 'transition') drawHero(state, alpha, Lv, t);

      ctx.restore(); // world translate

      // wind streaks (screen space, in front)
      if (w) drawWind(w, t);
      // foreground scraps / embers
      particles.draw(ctx, camX, 1);
      ctx.restore(); // shake

      // flood tint (multiply, screen space)
      fx.drawFlood(ctx);
      fx.drawOverlay(ctx);
      fx.drawSlide(ctx);
      return camX;
    },

    /** Called by the play scene when a fall begins (before the new level renders). */
    beginFallSlide(label) {
      fx.pageSlide(R.snapshot(), label);
    },
  };

  function blit(layer, x) {
    ctx.drawImage(layer.canvas, x, 0, layer.w, layer.h);
  }

  /** Draw only the visible slice of a wide pre-rendered layer. */
  function drawLayerSlice(layer, viewL) {
    const s = layer.scale;
    const x0 = Math.max(0, Math.floor(viewL) - 2);
    const w = Math.min(layer.w - x0, VIEW_W + 4);
    if (w <= 0) return;
    ctx.drawImage(layer.canvas, x0 * s, 0, w * s, layer.h * s, x0, 0, w, layer.h);
  }

  function drawHero(state, alpha, Lv, t) {
    const p = state.player;
    let x = lerp(p.prevX, p.x, alpha), y = lerp(p.prevY, p.y, alpha);
    if (Math.abs(p.x - p.prevX) > 48 || Math.abs(p.y - p.prevY) > 48) { x = p.x; y = p.y; }
    const fx0 = x + 8, fy0 = y + 28;
    // scarf: level color, or the region under the feet on the finale
    if (Lv.key === 'all') {
      const k = regionBelow(Lv.level, 'all', Math.floor(fx0 / TILE), Math.floor(fy0 / TILE));
      if (k) lastScarf = PAL[k].main;
    } else lastScarf = tri(Lv.key).main;

    // faint ink trail
    const speed = Math.hypot(p.vx, p.vy);
    if (speed > 60 && trail.length > 3 && !p.hidden) {
      const step = 1 + Math.floor(Math.min(4, speed / 90));
      ctx.save();
      ctx.strokeStyle = rgba(PAL.ink, 0.15);
      ctx.lineWidth = 3;
      ctx.beginPath();
      let n = 0;
      for (let i = trail.length - 1; i >= 0 && n < 6; i -= step, n++) {
        const q = trail[i];
        if (n === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]);
      }
      ctx.stroke();
      ctx.restore();
    }

    const w = state.wind;
    let wind = 0;
    if (w && !p.hidden) wind = w.phase === 'gust' ? w.dir : w.phase === 'warn' ? w.dir * (0.45 + 0.4 * w.progress) * (0.75 + 0.25 * Math.sin(t * 34)) : 0;
    const blinkInv = p.invuln > 0 && Math.floor(p.invuln / 4) % 2 === 0;
    let yy = fy0, draw = 1;
    if (respawnT >= 0) {
      if (respawnT < 0.15) { draw = 1 / 6; yy = fy0 - (1 - respawnT / 0.15) * 70; }
      else draw = lerp(1 / 6, 1, easeOut((respawnT - 0.15) / 0.28));
    }
    if (dropT >= 0) yy = fy0 - (1 - easeIn(dropT / 0.32)) * 150;
    drawNib(ctx, {
      x: fx0, y: yy, facing: p.facing || 1, anim: p.anim, animT: p.animT,
      walkDist: p.walkDist || 0, climbDist: p.climbDist || 0, vx: p.vx, vy: p.vy,
      time: t, scarf: lastScarf, boil: reduced ? -1 : Math.floor(state.frame / 6),
      alpha: blinkInv && respawnT < 0 ? 0.45 : 1, wind, draw,
      braking: p.anim === 'slide',
    });
  }

  function drawWind(w, t) {
    ctx.save();
    ctx.lineCap = 'round';
    if (w.phase === 'warn' || w.phase === 'gust') {
      // warn: a pencil-streak band sweeps in from the upwind edge; gust: it stays at full strength
      // (plus the fast streaks below) and only thins out during the last third
      const dir = w.dir || 1;
      const p = w.phase === 'warn' ? easeOut(Math.min(1, w.progress * 1.25))
        : w.progress > 0.66 ? 1 - (w.progress - 0.66) / 0.34 * 0.8 : 1;
      const x0 = dir > 0 ? 0 : VIEW_W;
      const band = 70 + p * 110;
      const g = ctx.createLinearGradient(x0, 0, x0 + dir * band, 0);
      g.addColorStop(0, rgba(PAL.pencil, 0.28 * p));
      g.addColorStop(1, rgba(PAL.pencil, 0));
      ctx.fillStyle = g;
      ctx.fillRect(dir > 0 ? 0 : VIEW_W - band, 44, band, VIEW_H - 44);
      const n = 14;
      for (let i = 0; i < n; i++) {
        const y = 62 + i * ((VIEW_H - 80) / n) + Math.sin(t * 3 + i * 1.7) * 8;
        const len = p * (120 + ((i * 53) % 170));
        const wob = Math.sin(t * 22 + i) * 3 * p;
        ctx.strokeStyle = rgba(PAL.ink2, 0.25 + 0.45 * p);
        ctx.lineWidth = 1.2 + (i % 3) * 0.5;
        ctx.beginPath();
        ctx.moveTo(x0, y);
        ctx.bezierCurveTo(x0 + dir * len * 0.33, y - 7 + wob, x0 + dir * len * 0.66, y + 5 - wob, x0 + dir * len, y - 2);
        ctx.stroke();
        // curl at the tip, like a hand-drawn gust glyph
        if (i % 3 === 0 && p > 0.4) {
          ctx.beginPath();
          ctx.arc(x0 + dir * len, y - 7, 5, Math.PI / 2, dir > 0 ? -Math.PI : Math.PI * 2, dir > 0);
          ctx.stroke();
        }
      }
    }
    for (const s of streaks) {
      ctx.strokeStyle = rgba(PAL.ink2, s.a);
      ctx.lineWidth = s.w || 1.6;
      const x = w.dir > 0 ? s.x : VIEW_W - s.x;
      ctx.beginPath();
      ctx.moveTo(x, s.y);
      ctx.lineTo(x - (w.dir || 1) * s.len, s.y - s.len * 0.08);
      ctx.stroke();
    }
    ctx.restore();
  }

  R.resize();
  return R;
}

function flagColumns(level) {
  const cols = new Map();
  for (const f of level.flags || []) {
    const c = cols.get(f.tx) || { tx: f.tx, min: f.ty, max: f.ty };
    c.min = Math.min(c.min, f.ty); c.max = Math.max(c.max, f.ty);
    cols.set(f.tx, c);
  }
  return [...cols.values()].map((c) => ({ x: c.tx * TILE + 16, top: c.min * TILE + 4, bottom: (c.max + 1) * TILE, tx: c.tx }));
}

function nearestFlag(Lv, p) {
  let best = null, bd = Infinity;
  for (const f of Lv.flagCols) {
    const d = Math.abs(f.x - (p.x + 8));
    if (d < bd) { bd = d; best = f; }
  }
  if (!best) return { x: p.x + 8, y: p.y + 14 };
  return { x: best.x, y: (best.top + best.bottom) / 2 };
}

export { LEVEL_KEYS };

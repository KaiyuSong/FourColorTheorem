import { PHYS as P, TILE } from './constants.js';
import { parseLevel, coinId } from './level-parse.js';
import { feet, cellX, playerBox, tileBox, overlaps } from './collide.js';
import { createPlayer, stepPlayer, animate, EMPTY_INPUT } from './player.js';
import { createRobots, stepRobots } from './robots.js';
import { updateHazards, touchesFire } from './hazards.js';

/** @typedef {import('./types.js').GameState} GameState */
const levelsByGame = new WeakMap();
const fallSpawnByGame = new WeakMap();
const copyBest = best => Object.fromEntries(Object.entries(best).map(([index, stats]) => [index, { ...stats }]));

/** @param {import('./types.js').LevelDef[]} levelDefs @param {import('./types.js').GameOptions} [opts] @returns {GameState} */
export function createGame(levelDefs, opts = {}) {
  const levels = levelDefs.map(parseLevel);
  const { debug = false, startLevel = 0, progress } = opts;
  const state = {
    frame: 0, phase: 'playing', phaseT: 0, hitstop: 0, debug, levelIndex: startLevel, level: levels[startLevel],
    lives: P.LIVES_START, checkpoints: {}, banked: new Set(progress?.banked),
    pending: {}, bonusGiven: new Set(progress?.bonusGiven), unlocked: progress?.unlocked ?? 0,
    best: copyBest(progress?.best ?? {}), quickReturn: false, transition: null, events: [], prevInput: EMPTY_INPUT,
  };
  levelsByGame.set(state, levels);
  levels.forEach(({ spawns }, index) => {
    if (spawns.coins.length && spawns.coins.every(cell => state.banked.has(coinId(index, cell)))) state.bonusGiven.add(index);
  });
  enter(state, startLevel, 'start');
  return state;
}

function setPhase(state, phase) {
  state.phase = phase;
  state.phaseT = 0;
}

function resetWorld(state, spawn, invuln = 0) {
  const { level, levelIndex, banked } = state;
  const pending = state.pending[levelIndex] ?? [];
  state.player = createPlayer(level, spawn, invuln);
  state.robots = createRobots(level);
  state.coins = level.spawns.coins.map(cell => {
    const id = coinId(levelIndex, cell);
    return { ...cell, id, x: cellX(cell.tx), y: cellX(cell.ty), banked: banked.has(id), collected: pending.includes(id) };
  });
  state.fires = level.spawns.fires.map((cell, index) => ({ ...cell, id: 'f' + index }));
  state.doors = level.spawns.doors.map((cell, index) => ({ ...cell, id: 'd' + index, occupied: false }));
  state.phaseClock = 0;
  state.hitstop = 0;
  updateHazards(state, false);
}

function countCoins(state) {
  return state.coins.filter(coin => coin.banked || coin.collected).length;
}

function enter(state, index, entry, preserveStats = false, useCheckpoint = false) {
  const level = levelsByGame.get(state)[index];
  if (!level) throw new RangeError('Unknown level index: ' + index);
  state.level = level;
  state.levelIndex = index;
  const cell = entry === 'fall' ? level.landing ?? level.start : level.start;
  if (entry === 'fall') fallSpawnByGame.set(state, feet(cell));
  else fallSpawnByGame.delete(state);
  const checkpoint = useCheckpoint ? state.checkpoints[index] : null;
  resetWorld(state, checkpoint ?? feet(cell));
  if (!preserveStats) state.stats = { frames: 0, deaths: 0, coinsCollected: countCoins(state), coinsTotal: state.coins.length };
  state.transition = null;
  setPhase(state, 'playing');
  state.events.push({ type: 'levelStart', levelIndex: index, entry });
}

/** @param {GameState} state */
export function drainEvents(state) {
  return state.events.splice(0);
}

/** @param {GameState} state @param {number} index @param {'select'|'fall'} [entry] */
export function gotoLevel(state, index, entry = 'select') {
  if (!levelsByGame.get(state)[index]) throw new RangeError('Unknown level index: ' + index);
  state.quickReturn = false;
  enter(state, index, entry);
  return state;
}

/** @param {GameState} state */
export function restartLevel(state) {
  const index = state.levelIndex;
  delete state.pending[index];
  delete state.checkpoints[index];
  state.quickReturn = false;
  enter(state, index, 'restart');
  return state;
}

/** @param {GameState} state */
export function continueAfterGameOver(state) {
  if (state.phase !== 'gameOver') return state;
  state.lives = P.LIVES_START;
  return restartLevel(state);
}

/** @param {GameState} state @returns {import('./types.js').Progress} */
export function getProgress(state) {
  return { unlocked: state.unlocked, banked: [...state.banked], bonusGiven: [...state.bonusGiven], best: copyBest(state.best) };
}

/** @param {GameState} state */
export function advanceLevel(state) {
  if (state.phase !== 'levelComplete') return state;
  state.quickReturn = false;
  if (state.levelIndex + 1 === levelsByGame.get(state).length) {
    setPhase(state, 'victory');
    state.events.push({ type: 'victory' });
  } else enter(state, state.levelIndex + 1, 'start', false, true);
  return state;
}

function bankCoins(state) {
  const { levelIndex, coins, banked, bonusGiven, events } = state;
  for (const coin of coins) {
    if (!coin.collected) continue;
    banked.add(coin.id);
    coin.banked = true;
    coin.collected = false;
  }
  delete state.pending[levelIndex];
  if (coins.length && coins.every(coin => coin.banked) && !bonusGiven.has(levelIndex)) {
    state.lives = Math.min(P.LIVES_MAX, state.lives + 1);
    bonusGiven.add(levelIndex);
    events.push({ type: 'allCoins', levelIndex }, { type: 'extraLife', lives: state.lives });
  }
}

function complete(state) {
  bankCoins(state);
  const { levelIndex, stats, quickReturn } = state;
  if (!quickReturn) {
    const best = state.best[levelIndex];
    state.best[levelIndex] = {
      frames: Math.min(best?.frames ?? Infinity, stats.frames),
      deaths: Math.min(best?.deaths ?? Infinity, stats.deaths),
      coins: Math.max(best?.coins ?? 0, stats.coinsCollected),
    };
    state.unlocked = Math.max(state.unlocked, levelIndex + 1);
  }
  setPhase(state, 'levelComplete');
  state.events.push({ type: 'levelComplete', levelIndex, stats: { ...stats }, quick: quickReturn });
}

/** @param {GameState} state */
export function debugSkip(state) {
  if (state.debug && state.phase === 'playing') complete(state);
  return state;
}

function collect(state, box) {
  for (const coin of state.coins) {
    if (coin.banked || coin.collected || !overlaps(box, { x: coin.x - 10, y: coin.y - 10, w: 20, h: 20 })) continue;
    coin.collected = true;
    (state.pending[state.levelIndex] ??= []).push(coin.id);
    const count = ++state.stats.coinsCollected;
    state.events.push({ type: 'coin', id: coin.id, x: coin.x, y: coin.y, count, total: state.stats.coinsTotal });
  }
}

function die(state, cause) {
  const { player, stats } = state;
  state.events.push({ type: 'death', cause, x: player.x, y: player.y });
  state.lives--;
  stats.deaths++;
  state.hitstop = P.HITSTOP;
  animate(player, 'dying');
  setPhase(state, 'dying');
}

function stepDying(state) {
  state.hitstop = Math.max(0, state.hitstop - 1);
  state.player.animT++;
  if (state.phaseT < P.DYING) return;
  delete state.pending[state.levelIndex];
  if (state.lives === 0) {
    for (const coin of state.coins) coin.collected = false;
    state.stats.coinsCollected = countCoins(state);
    setPhase(state, 'gameOver');
    state.events.push({ type: 'gameOver' });
    return;
  }
  const spawn = fallSpawnByGame.get(state) ?? state.checkpoints[state.levelIndex] ?? feet(state.level.start);
  resetWorld(state, spawn, P.RESPAWN_INVULN);
  state.stats.coinsCollected = countCoins(state);
  setPhase(state, 'playing');
  state.events.push({ type: 'respawn', x: state.player.x, y: state.player.y });
}

function stepFall(state) {
  const fall = state.transition;
  if (++fall.t < fall.dur) return;
  const sameLevel = fall.from === fall.to;
  if (sameLevel) {
    fallSpawnByGame.delete(state);
    resetWorld(state, feet(state.level.start));
    state.transition = null;
    setPhase(state, 'playing');
    state.events.push({ type: 'levelStart', levelIndex: fall.to, entry: 'fall' });
  } else enter(state, fall.to, 'fall');
}

/** @param {GameState} state @param {import('./types.js').InputState} input @returns {GameState} */
export function step(state, input) {
  state.frame++;
  const action = input.action && !state.prevInput.action;
  state.prevInput = { ...input };
  if (state.phase === 'levelComplete' || state.phase === 'gameOver' || state.phase === 'victory') return state;
  state.phaseT++;
  if (state.phase === 'dying') {
    stepDying(state);
    return state;
  }
  if (state.phase === 'transition') {
    stepFall(state);
    return state;
  }

  state.phaseClock++;
  state.stats.frames++;
  updateHazards(state, true);
  stepRobots(state.level, state.robots, state.events);
  stepPlayer(state, input, action);
  const { player: p, level } = state;
  if (p.y > level.height * TILE) {
    const from = state.levelIndex, to = Math.max(0, from - 1);
    if (from > to) state.quickReturn = true;
    state.transition = { kind: 'fall', from, to, t: 0, dur: P.FALL_TRANS };
    setPhase(state, 'transition');
    state.events.push({ type: 'fall', from, to });
    return state;
  }

  const box = playerBox(p);
  if (!p.hidden && !p.invuln) {
    const inner = { x: p.x + 2, y: p.y + 4, w: 12, h: 24 };
    if (state.robots.some(robot => overlaps(inner, robot))) die(state, 'robot');
    else if (state.fire && touchesFire(state, box)) die(state, 'fire');
    if (state.phase === 'dying') return state;
  }
  if (p.invuln) p.invuln--;
  collect(state, box);
  if (level.checkpoint && !state.checkpoints[state.levelIndex] && overlaps(box, tileBox(level.checkpoint))) {
    const spawn = feet(level.checkpoint);
    state.checkpoints[state.levelIndex] = spawn;
    bankCoins(state);
    state.events.push({ type: 'checkpoint', ...spawn });
  }
  if (level.flags.some(cell => overlaps(box, tileBox(cell)))) complete(state);
  return state;
}

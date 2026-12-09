import { createGame, gotoLevel, step, drainEvents } from './game.js';
import { tile, PLAYER_H, PLAYER_W } from './collide.js';
import { EMPTY_INPUT } from './player.js';

/** @typedef {import('./types.js').GameState} GameState */
/** @typedef {import('./types.js').InputState} InputState */
/** @typedef {{tileXMin?:number,tileXMax?:number,tileYMin?:number,tileYMax?:number,grounded?:boolean,climbing?:boolean,hidden?:boolean,windPhase?:string,firePhase?:string,firePhaseB?:string,phase?:string,robotAway?:{id:string,minDist:number}}} ReplayCondition */
/** @typedef {{hold:string,frames:number}|{hold:string,until:ReplayCondition,max:number}} ReplayStep */
/** @typedef {{level:number,entry?:'start'|'fall',description?:string,expect:{event:string,maxFrames?:number,coins?:'all'|number,maxDeaths?:number},steps:ReplayStep[]}} Replay */
/** @typedef {{nextInput:(state:GameState)=>InputState|null,done:boolean,error:string|null,stepIndex:number}} ReplayDriver */
/** @typedef {{stepIndex:number,frame:number,player:ReturnType<typeof position>,events:import('./types.js').GameEvent[]}} ReplayTrace */
/** @typedef {{ok:boolean,frames:number,reason?:string,events:import('./types.js').GameEvent[],stats:import('./types.js').Stats,trace?:ReplayTrace[]}} ReplayResult */

function position(state) {
  const { x, y, anim } = state.player;
  return { x, y, tx: tile(x + PLAYER_W / 2), ty: tile(y + PLAYER_H / 2), anim };
}

const conditions = {
  tileXMin: (s, v) => position(s).tx >= v,
  tileXMax: (s, v) => position(s).tx <= v,
  tileYMin: (s, v) => position(s).ty >= v,
  tileYMax: (s, v) => position(s).ty <= v,
  grounded: (s, v) => s.player.grounded === v,
  climbing: (s, v) => s.player.climbing === v,
  hidden: (s, v) => s.player.hidden === v,
  windPhase: (s, v) => s.wind?.phase === v,
  firePhase: (s, v) => s.fire?.A?.phase === v,
  firePhaseB: (s, v) => s.fire?.B?.phase === v,
  phase: (s, v) => s.phase === v,
  robotAway: (s, { id, minDist }) => {
    const robot = s.robots.find(r => r.id === id);
    if (!robot) return false;
    const dx = robot.x + robot.w / 2 - s.player.x - PLAYER_W / 2;
    const dy = robot.y + robot.h / 2 - s.player.y - PLAYER_H / 2;
    return dx * robot.dir > 0 && Math.hypot(dx, dy) >= minDist;
  },
};

/** @param {string} hold @returns {InputState} */
export function decodeInput(hold) {
  return { left: hold.includes('L'), right: hold.includes('R'), up: hold.includes('U'),
    down: hold.includes('D'), action: hold.includes('A') };
}

/** @param {InputState} input */
export function encodeInput(input) {
  return Object.keys(EMPTY_INPUT).filter(key => input[key]).map(key => key[0].toUpperCase()).join('');
}

function compile({ hold, frames, until, max }, index) {
  if (typeof hold !== 'string' || !/^[LRUDA]*$/.test(hold)) throw new Error('Invalid hold in step ' + index);
  if ((frames === undefined) === (until === undefined)) throw new Error('Expected frames or until in step ' + index);
  const limit = frames ?? max;
  if (!Number.isSafeInteger(limit) || limit < 1) throw new Error('Invalid frame limit in step ' + index);
  const predicates = until === undefined ? null : Object.entries(until).map(([key, value]) => {
    if (!Object.hasOwn(conditions, key)) throw new Error('Unknown condition: ' + key);
    return state => conditions[key](state, value);
  });
  return { input: Object.freeze(decodeInput(hold)), limit, predicates };
}

/** @param {Replay} replay @returns {ReplayDriver} */
export function createReplayDriver(replay) {
  let steps, error = null, stepIndex = 0, elapsed = 0, grace = 0;
  try {
    steps = replay.steps.map(compile);
  } catch (failure) {
    error = failure.message;
    steps = [];
  }
  return {
    get done() { return !error && stepIndex === steps.length; },
    get error() { return error; },
    get stepIndex() { return stepIndex; },
    nextInput(state) {
      if (error) return null;
      while (stepIndex < steps.length) {
        const { input, limit, predicates } = steps[stepIndex];
        if (predicates ? predicates.every(test => test(state)) : elapsed === limit) {
          stepIndex++;
          elapsed = 0;
          continue;
        }
        if (elapsed === limit) {
          const { x, y, tx, ty, anim } = position(state);
          error = 'step ' + stepIndex + ' timeout at frame ' + state.frame + ' player(' + tx + ',' + ty + ') anim=' + anim
            + ' x=' + x + ' y=' + y;
          return null;
        }
        elapsed++;
        return input;
      }
      return grace++ < 120 ? EMPTY_INPUT : null;
    },
  };
}

/** @param {import('./types.js').LevelDef[]} levelDefs @param {Replay} replay @param {{trace?:boolean}} [opts] @returns {ReplayResult} */
export function runReplay(levelDefs, replay, opts = {}) {
  const index = replay.level - 1;
  const state = createGame(levelDefs, { startLevel: index });
  if (replay.entry === 'fall') {
    drainEvents(state);
    gotoLevel(state, index, 'fall');
  }
  const driver = createReplayDriver(replay);
  const events = drainEvents(state);
  const expect = replay.expect;
  const maxFrames = expect.maxFrames ?? Infinity;
  const trace = [];
  let reached = events.some(event => event.type === expect.event);
  while (!reached && state.frame < maxFrames) {
    const input = driver.nextInput(state);
    if (!input) break;
    step(state, input);
    const newEvents = drainEvents(state);
    events.push(...newEvents);
    if (opts.trace) trace.push({ stepIndex: driver.stepIndex, frame: state.frame, player: position(state), events: newEvents });
    reached = newEvents.some(event => event.type === expect.event);
  }
  let reason;
  const stats = { ...state.stats };
  const coins = expect.coins === 'all' ? stats.coinsTotal : expect.coins;
  if (driver.error) reason = driver.error;
  else if (!reached) reason = 'Expected ' + expect.event + (state.frame >= maxFrames ? ' within maxFrames' : ' before replay ended');
  else if (coins !== undefined && coins !== stats.coinsCollected) reason = 'Expected ' + coins + ' coins, got ' + stats.coinsCollected;
  else if (stats.deaths > (expect.maxDeaths ?? Infinity)) reason = 'Exceeded maxDeaths: ' + stats.deaths;
  return { ok: !reason, frames: state.frame, ...(reason ? { reason } : {}), events, stats,
    ...(opts.trace ? { trace } : {}) };
}

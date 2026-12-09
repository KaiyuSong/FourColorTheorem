import { overlaps } from './collide.js';
import { TILE } from './constants.js';

export const FIRE_GROUPS = /** @type {const} */ (['A', 'B']);
const cycle = (t, period) => ((t % period) + period) % period;

/** @param {import('./types.js').WindConfig} config @returns {import('./types.js').WindPhase} */
export function windAt(config, frame) {
  const { period, warnFrames, gustFrames, offset, dir } = config;
  const t = cycle(frame + offset, period);
  const gust = period - gustFrames, warn = gust - warnFrames;
  if (t >= gust) return { phase: 'gust', t: t - gust, progress: (t - gust) / gustFrames, dir };
  if (t >= warn) return { phase: 'warn', t: t - warn, progress: (t - warn) / warnFrames, dir };
  return { phase: 'calm', t, progress: t / warn, dir };
}

/** @param {import('./types.js').FireConfig} config @returns {import('./types.js').FirePhase} */
export function fireAt(config, frame, group) {
  const { period, onFrames, warnFrames, offsetB } = config;
  const t = cycle(frame + (group === 'B' ? offsetB : 0), period);
  const on = period - onFrames, warn = on - warnFrames;
  if (t >= on) return { phase: 'on', t: t - on, progress: (t - on) / onFrames };
  if (t >= warn) return { phase: 'warn', t: t - warn, progress: (t - warn) / warnFrames };
  return { phase: 'off', t, progress: t / warn };
}

/** @param {import('./types.js').GameState} state */
export function updateHazards(state, emit) {
  const { level, phaseClock, events } = state;
  const windTypes = { calm: 'windCalm', warn: 'windWarn', gust: 'gust' };
  const fireTypes = { off: 'fireOff', warn: 'fireWarn', on: 'fireOn' };
  if (level.wind) {
    const wind = windAt(level.wind, phaseClock);
    if (emit && wind.phase !== state.wind?.phase) events.push({ type: windTypes[wind.phase] });
    if (emit && wind.phase === 'gust' && wind.t === level.wind.gustFrames - 12) events.push({ type: 'gustEnding' });
    state.wind = wind;
  } else state.wind = null;

  if (!level.fire) {
    state.fire = null;
    return;
  }
  const fire = { A: null, B: null };
  for (const group of FIRE_GROUPS) {
    if (!state.fires.some(tile => tile.group === group)) continue;
    const phase = fireAt(level.fire, phaseClock, group);
    if (emit && phase.phase !== state.fire?.[group]?.phase) events.push({ type: fireTypes[phase.phase], group });
    if (emit && phase.phase === 'on' && phase.t === level.fire.onFrames - 12) events.push({ type: 'fireEnding', group });
    fire[group] = phase;
  }
  state.fire = fire;
}

export function touchesFire(state, box) {
  return state.fires.some(({ tx, ty, group }) => state.fire[group]?.phase === 'on'
    && overlaps(box, { x: tx * TILE + 6, y: ty * TILE + 10, w: TILE - 12, h: TILE - 10 }));
}

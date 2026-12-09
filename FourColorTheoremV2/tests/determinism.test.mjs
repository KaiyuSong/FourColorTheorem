import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { createReplayDriver, runReplay, step, drainEvents } from '../src/core/index.js';
import { decodeInput, encodeInput } from '../src/core/replay.js';
import { mulberry32 } from '../src/core/rng.js';
import { flat, game, windy, level, robot } from './fixtures/levels.js';

const replay = { level: 1, expect: { event: 'levelComplete', coins: 'all', maxFrames: 300, maxDeaths: 0 },
  steps: [{ hold: '', frames: 2 }, { hold: 'R', until: { tileXMin: 7, tileXMax: 8, tileYMin: 2,
    tileYMax: 2, grounded: true, climbing: false, hidden: false, phase: 'playing' }, max: 100 }, { hold: 'R', frames: 70 }] };

function manual() {
  const state = game(), driver = createReplayDriver(replay);
  const events = drainEvents(state), hashes = [];
  for (let input; (input = driver.nextInput(state));) {
    step(state, input);
    const snapshot = JSON.stringify(state, (key, value) => value instanceof Set ? [...value] : value);
    hashes.push(createHash('sha256').update(snapshot).digest('hex'));
    const current = drainEvents(state);
    events.push(...current);
    if (current.some(e => e.type === replay.expect.event)) break;
  }
  return { hashes, events, frames: state.frame, stats: state.stats };
}

test('deterministic per-frame state and identical replay driver outcome', () => {
  const first = manual();
  assert.deepEqual(first, manual());
  const result = runReplay([flat], replay, { trace: true });
  assert.equal(result.ok, true);
  assert.deepEqual(result.events, first.events);
  assert.deepEqual(result.stats, first.stats);
  assert.equal(result.frames, first.frames);
  assert.equal(result.trace.at(-1).frame, first.frames);
  assert.equal(encodeInput(decodeInput('LRUDA')), 'LRUDA');
  assert.equal(mulberry32(123)(), mulberry32(123)());
});

test('replay timeout, grace, expectations and landing entry', () => {
  const withSteps = steps => ({ ...replay, steps });
  const result = runReplay([flat], withSteps([{ hold: '', until: { robotAway: { id: 'r2', minDist: 96 } }, max: 2 }]));
  assert.match(result.reason, /step 0 timeout at frame 2/);
  assert.match(runReplay([flat], withSteps([{ hold: '?', frames: 1 }])).reason, /Invalid hold/);
  assert.match(runReplay([flat], withSteps([{ hold: '', until: { bogus: true }, max: 1 }])).reason, /Unknown condition/);
  const empty = runReplay([flat], withSteps([]));
  assert.equal(empty.frames, 120);
  assert.equal(empty.ok, false);
  const expect = options => runReplay([flat], { ...replay, expect: { ...replay.expect, ...options } });
  assert.match(expect({ coins: 0 }).reason, /Expected 0 coins/);
  assert.match(expect({ maxFrames: 1 }).reason, /within maxFrames/);
  const landing = runReplay([flat], { ...withSteps([{ hold: 'R', frames: 30 }]), entry: 'fall' });
  assert.equal(landing.events[0].entry, 'fall');
});

test('driver can condition on wind and both fire groups', () => {
  const def = level(['.S...F.f..>', '###########'], { mechanics: windy.mechanics });
  const result = runReplay([def], { level: 1, expect: { event: 'gust' }, steps: [
    { hold: '', until: { windPhase: 'warn', firePhase: 'warn', firePhaseB: 'on' }, max: 90 },
    { hold: '', frames: 100 },
  ] });
  assert.equal(result.ok, true);
  assert.equal(result.frames, 114);
});

test('robotAway uses distance and direction, and replay enforces death limit', () => {
  const driver = createReplayDriver({ steps: [
    { hold: 'L', until: { robotAway: { id: 'r0', minDist: 96 } }, max: 3 },
    { hold: 'R', frames: 1 },
  ] });
  const state = game(robot);
  state.robots[0].dir = -1;
  assert.equal(driver.nextInput(state).left, true);
  state.robots[0].dir = 1;
  assert.equal(driver.nextInput(state).right, true);
  assert.equal(driver.stepIndex, 1);
  const result = runReplay([robot], { level: 1, expect: { event: 'death', maxDeaths: 0 },
    steps: [{ hold: 'R', frames: 140 }] });
  assert.equal(result.stats.deaths, 1);
  assert.match(result.reason, /Exceeded maxDeaths/);
});

test('core modules contain no ambient randomness, clock or DOM access', () => {
  const dir = new URL('../src/core/', import.meta.url);
  for (const name of readdirSync(dir)) {
    assert.doesNotMatch(readFileSync(new URL(name, dir), 'utf8'), /\b(?:Date|performance|document|window)\b|Math\.random/);
  }
});

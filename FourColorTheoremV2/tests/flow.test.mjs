import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, getProgress, debugSkip, advanceLevel, drainEvents, gotoLevel, restartLevel } from '../src/core/index.js';
import { game, flat, place, tick } from './fixtures/levels.js';

test('events append across steps, frozen phase tracks input and frame only', () => {
  const state = game();
  assert.equal(debugSkip(state), state);
  assert.equal(state.phase, 'playing');
  place(state, 4);
  tick(state);
  place(state, 11);
  tick(state);
  const phaseT = state.phaseT, frame = state.frame;
  tick(state, 'A', 5);
  assert.equal(state.phaseT, phaseT);
  assert.equal(state.frame, frame + 5);
  assert.equal(state.prevInput.action, true);
  assert.deepEqual(drainEvents(state).map(e => e.type), ['levelStart', 'coin', 'allCoins', 'extraLife', 'levelComplete']);
  assert.deepEqual(drainEvents(state), []);
});

test('clear levels then enter victory; best stats optimize independently', () => {
  const state = createGame(Array(5).fill(flat), { debug: true, progress: { best: { 0: { frames: 20, deaths: 0, coins: 0 } } } });
  assert.equal(getProgress(state).unlocked, 0);
  assert.equal(advanceLevel(state), state);
  place(state, 4);
  tick(state);
  state.stats.deaths = 1;
  debugSkip(state);
  assert.deepEqual(getProgress(state).best[0], { frames: 1, deaths: 0, coins: 1 });
  assert.equal(getProgress(state).unlocked, 1);
  for (let i = 1; i < 5; i++) {
    advanceLevel(state);
    assert.equal(state.levelIndex, i);
    assert.equal(state.phase, 'playing');
    debugSkip(state);
  }
  assert.equal(getProgress(state).unlocked, 5);
  advanceLevel(state);
  assert.equal(state.phase, 'victory');
  assert.equal(drainEvents(state).at(-1).type, 'victory');
  const save = getProgress(state);
  save.best[0].frames = 900;
  assert.equal(state.best[0].frames, 1);
});

test('explicit goto fall and select, restart resets attempt and preserves lives', () => {
  const state = createGame([flat, flat]);
  assert.throws(() => gotoLevel(state, -1), /level index/);
  gotoLevel(state, 1, 'fall');
  assert.equal(state.player.x, 296);
  assert.equal(state.quickReturn, false);
  gotoLevel(state, 1);
  assert.equal(state.player.x, 40);
  state.checkpoints[1] = { x: 240, y: 96 };
  state.lives = 7;
  place(state, 4);
  tick(state);
  restartLevel(state);
  assert.equal(state.checkpoints[1], undefined);
  assert.equal(state.pending[1], undefined);
  assert.equal(state.lives, 7);
  assert.deepEqual(state.stats, { frames: 0, deaths: 0, coinsCollected: 0, coinsTotal: 1 });
});

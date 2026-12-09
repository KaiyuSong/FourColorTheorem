import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, advanceLevel, drainEvents, restartLevel } from '../src/core/index.js';
import { game, flat, level, place, tick } from './fixtures/levels.js';

const fall = state => {
  state.player.y = state.level.height * 32 + 1;
  tick(state);
};

test('bottom fall returns to previous L, keeps pending and advances to saved checkpoint', () => {
  const old = level(['.S.|R|...L.>', '############']);
  const state = createGame([old, flat], { startLevel: 1, progress: { unlocked: 1 } });
  state.checkpoints[1] = { x: 240, y: 96 };
  place(state, 4);
  tick(state);
  fall(state);
  assert.equal(state.lives, 10);
  assert.deepEqual(state.pending[1], ['L2:c4,2']);
  assert.deepEqual(state.transition, { kind: 'fall', from: 1, to: 0, t: 0, dur: 40 });
  tick(state, '', 39);
  assert.equal(state.phase, 'transition');
  tick(state);
  assert.equal(state.player.x, 296);
  assert.equal(state.quickReturn, true);
  assert.deepEqual(drainEvents(state).at(-1), { type: 'levelStart', entry: 'fall', levelIndex: 0 });
  place(state, 4, 0);
  tick(state, '', 46);
  assert.equal(state.quickReturn, true);
  place(state, 11, 0);
  tick(state);
  assert.equal(drainEvents(state).at(-1).quick, true);
  assert.equal(state.best[0], undefined);
  assert.equal(state.unlocked, 1);
  advanceLevel(state);
  assert.equal(state.player.x, 232);
  assert.equal(state.quickReturn, false);
  assert.equal(state.coins[0].collected, true);
  assert.equal(state.stats.frames, 0);
});

test('first level drops back to S with same stats and still shows first clear', () => {
  const state = game();
  place(state, 4);
  tick(state);
  fall(state);
  const stats = { ...state.stats };
  tick(state, '', 40);
  assert.equal(state.player.x, 40);
  assert.equal(state.quickReturn, false);
  assert.deepEqual(state.stats, stats);
  assert.equal(state.coins[0].collected, true);
  place(state, 11);
  tick(state);
  assert.equal(drainEvents(state).at(-1).quick, false);
});

test('death on a fall return respawns at L until the current page is restarted', () => {
  const old = level(['.S.|R|.K.L.>', '############']);
  const state = createGame([old, flat], { startLevel: 1 });
  state.checkpoints[0] = { x: 240, y: 32 };
  fall(state);
  tick(state, '', 40);
  const landing = { x: state.player.x, y: state.player.y };
  assert.equal(landing.x, 296);

  place(state, 4, 0);
  tick(state);
  assert.equal(state.phase, 'dying');
  tick(state, '', 45);
  assert.equal(state.phase, 'playing');
  assert.deepEqual(drainEvents(state).at(-1), { type: 'respawn', ...landing });
  assert.equal(state.quickReturn, true);

  restartLevel(state);
  assert.equal(state.levelIndex, 0);
  assert.equal(state.quickReturn, false);
  assert.equal(state.player.x, 40);
  place(state, 4, 0);
  tick(state, '', 46);
  assert.equal(state.player.x, 40);
});

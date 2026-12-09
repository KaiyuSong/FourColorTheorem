import test from 'node:test';
import assert from 'node:assert/strict';
import { getProgress, drainEvents, restartLevel } from '../src/core/index.js';
import { game, level, flat, place, tick } from './fixtures/levels.js';

test('pending is lost on death and becomes available for pickup again', () => {
  const def = level(['.S.c..|R|.>', '###########']);
  const state = game(def);
  place(state, 3, 0);
  tick(state);
  assert.deepEqual(state.pending[0], ['L1:c3,0']);
  assert.equal(drainEvents(state).at(-1).count, 1);
  place(state, 7, 0);
  tick(state, '', 46);
  assert.equal(state.coins[0].collected, false);
  assert.equal(state.stats.coinsCollected, 0);
  assert.equal(state.pending[0], undefined);
  place(state, 3, 0);
  tick(state);
  assert.equal(state.coins[0].collected, true);
});

test('checkpoint banks pending, rewards once, and old progress infers redeemed bonus', () => {
  const def = level(['.S.c.K.|R|.>', '############']);
  const state = game(def);
  place(state, 3, 0);
  tick(state);
  place(state, 5, 0);
  tick(state, '', 2);
  assert.equal(state.lives, 11);
  assert.equal(state.coins[0].banked, true);
  assert.equal(state.coins[0].collected, false);
  assert.equal(state.pending[0], undefined);
  assert.deepEqual(state.checkpoints[0], { x: 176, y: 32 });
  assert.equal(drainEvents(state).filter(e => e.type === 'checkpoint').length, 1);
  const progress = getProgress(state);
  assert.deepEqual(progress.bonusGiven, [0]);
  place(state, 8, 0);
  tick(state, '', 46);
  assert.equal(state.player.x, 168);
  assert.equal(state.stats.coinsCollected, 1);
  for (const save of [progress, { ...progress, bonusGiven: undefined }]) {
    const saved = game(def, { progress: save });
    place(saved, 3, 0);
    tick(saved);
    place(saved, 11, 0);
    tick(saved);
    assert.equal(saved.lives, 10);
    assert.equal(saved.stats.coinsCollected, 1);
    assert.equal(drainEvents(saved).some(e => e.type === 'coin' || e.type === 'extraLife'), false);
  }
});

test('flag banks pending and caps award at maximum lives', () => {
  const state = game();
  state.lives = 99;
  place(state, 4);
  tick(state);
  restartLevel(state);
  assert.equal(state.pending[0], undefined);
  place(state, 4);
  tick(state);
  place(state, 11);
  tick(state);
  assert.equal(state.lives, 99);
  assert.equal(state.banked.size, 1);
  assert.deepEqual(drainEvents(state).filter(e => e.type === 'extraLife'), [{ type: 'extraLife', lives: 99 }]);
  assert.equal(state.level.def, flat);
});

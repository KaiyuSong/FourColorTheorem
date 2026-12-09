import test from 'node:test';
import assert from 'node:assert/strict';
import { continueAfterGameOver, drainEvents, PHYS as P } from '../src/core/index.js';
import { game, robot, place, tick } from './fixtures/levels.js';

test('death freezes simulation, hitstop counts down, respawn occurs exactly at 45', () => {
  const state = game(robot);
  assert.equal(state.lives, P.LIVES_START);
  assert.equal(P.LIVES_MAX, 99);
  place(state, 5);
  tick(state);
  assert.equal(state.lives, 9);
  assert.equal(state.stats.deaths, 1);
  const r = state.robots[0], x = r.x, clock = state.phaseClock;
  for (let i = 6; i > 0; i--) {
    assert.equal(state.hitstop, i);
    tick(state);
  }
  tick(state, '', 38);
  assert.equal(state.phase, 'dying');
  assert.equal(state.robots[0], r);
  assert.equal(r.x, x);
  assert.equal(state.phaseClock, clock);
  drainEvents(state);
  tick(state);
  assert.deepEqual(drainEvents(state).map(e => e.type), ['respawn']);
  assert.equal(state.phase, 'playing');
  assert.equal(state.player.invuln, 60);
});

test('last life reaches game over and continue clears current attempt', () => {
  const state = game(robot);
  assert.equal(continueAfterGameOver(state), state);
  state.lives = 1;
  state.checkpoints[0] = { x: 240, y: 96 };
  place(state, 5);
  tick(state, '', 46);
  assert.equal(state.phase, 'gameOver');
  assert.equal(state.lives, 0);
  assert.equal(drainEvents(state).at(-1).type, 'gameOver');
  continueAfterGameOver(state);
  assert.equal(state.player.x, 40);
  assert.equal(state.lives, 10);
  assert.equal(state.phase, 'playing');
  assert.equal(state.stats.deaths, 0);
  assert.equal(state.checkpoints[0], undefined);
});

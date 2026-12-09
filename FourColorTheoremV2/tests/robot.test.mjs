import test from 'node:test';
import assert from 'node:assert/strict';
import { drainEvents } from '../src/core/index.js';
import { game, robot, place, tick, until } from './fixtures/levels.js';

test('robot warns for 18 frames, reverses and warns at the other end', () => {
  const state = game(robot);
  const r = state.robots[0];
  until(state, () => r.state === 'warn');
  assert.equal(r.x, r.maxX);
  assert.equal(drainEvents(state).at(-1).type, 'robotTurnWarn');
  tick(state, '', 17);
  assert.equal(r.state, 'warn');
  tick(state);
  assert.equal(r.dir, -1);
  assert.equal(drainEvents(state).at(-1).type, 'robotTurn');
  until(state, () => r.state === 'warn');
  assert.equal(r.x, r.minX);
});

test('robot kills vulnerable players and resets at respawn', () => {
  const state = game(robot);
  const p = place(state, 5);
  p.invuln = 1;
  tick(state);
  assert.equal(state.phase, 'playing');
  tick(state);
  assert.equal(state.phase, 'dying');
  assert.equal(drainEvents(state).at(-1).cause, 'robot');
  tick(state, '', 45);
  assert.equal(state.robots[0].x, state.robots[0].spawnX);
  assert.equal(state.robots[0].dir, 1);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { drainEvents, PHYS as P } from '../src/core/index.js';
import { game, tick, place, robot, level } from './fixtures/levels.js';

test('door buffers early input, brakes on ice and ignores held action during transitions', () => {
  const state = game(level(['.S....D.....>', '~~~~~~~~~~~~~']));
  const p = place(state, 6, 0, -50);
  p.vx = P.ICE_MAX;
  tick(state, 'RA', 6);
  assert.equal(p.hidden, false);
  tick(state, 'RA');
  assert.equal(p.anim, 'doorIn');
  assert.equal(p.vx, 0);
  assert.equal(state.doors[0].occupied, true);
  const x = p.x;
  tick(state, 'RA', 12);
  assert.equal(p.anim, 'hidden');
  tick(state, 'RA', 20);
  assert.equal(p.x, x);
  tick(state);
  tick(state, 'A');
  assert.equal(p.anim, 'doorOut');
  tick(state, '', 11);
  assert.equal(p.hidden, true);
  tick(state, 'A');
  assert.equal(p.hidden, false);
  assert.equal(state.doors[0].occupied, false);
  assert.deepEqual(drainEvents(state).filter(e => e.type.startsWith('door')).map(e => e.type), ['doorEnter', 'doorExit']);
});

test('door requires grounded proximity and shields from both wind and passing robots', () => {
  const state = game(level(robot.rows, { mechanics: ['wind'] }));
  tick(state, 'A');
  assert.equal(state.player.hidden, false);
  tick(state);
  const p = place(state, 7);
  p.y -= 20;
  tick(state, 'A');
  assert.equal(p.hidden, false);
  tick(state, '', 10);
  tick(state, 'A');
  const x = p.x;
  tick(state, '', 180);
  assert.equal(p.hidden, true);
  assert.equal(p.x, x);
  assert.notEqual(state.robots[0].x, state.robots[0].spawnX);
  assert.equal(state.lives, 10);
});

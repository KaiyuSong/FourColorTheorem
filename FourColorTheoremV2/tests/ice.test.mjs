import test from 'node:test';
import assert from 'node:assert/strict';
import { PHYS as P } from '../src/core/index.js';
import { game, level, tick, place, until } from './fixtures/levels.js';

test('ice top speed, reversal, sliding distance and friction pad', () => {
  const state = game(level(['.S' + '.'.repeat(36), '~'.repeat(27) + '#'.repeat(11)], { mechanics: ['ice'] }));
  const p = state.player;
  tick(state, 'R', 24);
  assert.equal(p.vx, P.ICE_MAX);
  assert.equal(p.anim, 'walk');
  tick(state, 'L');
  assert.equal(p.vx, P.ICE_MAX - P.ICE_TURN / 60);
  assert.equal(p.anim, 'slide');
  tick(state, 'R', 2);
  const x = p.x;
  tick(state, '', 42);
  assert.equal(p.vx, 0);
  assert.ok(p.x - x >= 110 && p.x - x <= 125);
  place(state, 26, 0);
  p.vx = P.ICE_MAX;
  until(state, s => !s.player.onIce, 'R');
  const speed = p.vx;
  tick(state, '');
  assert.equal(p.vx, speed - P.WALK_FRICTION / 60);
});

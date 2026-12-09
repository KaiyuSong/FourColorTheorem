import test from 'node:test';
import assert from 'node:assert/strict';
import { drainEvents } from '../src/core/index.js';
import { game, fire, place, tick, level } from './fixtures/levels.js';

test('fire warnings are harmless, group offsets differ, hitbox is inset and respawn resets clock', () => {
  const state = game(fire);
  assert.equal(state.fire.A.phase, 'off');
  assert.equal(state.fire.B.phase, 'on');
  tick(state, '', 64);
  place(state, 4);
  tick(state, '', 35);
  assert.equal(state.fire.A.phase, 'warn');
  assert.equal(state.phase, 'playing');
  place(state, 4, 2, -19);
  tick(state);
  assert.equal(state.fire.A.phase, 'on');
  assert.equal(state.fire.B.phase, 'off');
  assert.equal(state.phase, 'playing');
  place(state, 4);
  tick(state);
  assert.equal(state.phase, 'dying');
  assert.equal(drainEvents(state).at(-1).cause, 'fire');
  tick(state, '', 45);
  assert.equal(state.phaseClock, 0);
  assert.equal(state.fire.A.phase, 'off');
});

test('fire ending events only fire for groups present', () => {
  const state = game(level(['.S..F..>', '########']));
  tick(state, '', 200);
  assert.equal(state.fire.B, null);
  assert.deepEqual(drainEvents(state).filter(e => e.group).map(e => [e.type, e.group]),
    [['fireWarn', 'A'], ['fireOn', 'A'], ['fireEnding', 'A'], ['fireOff', 'A']]);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { drainEvents } from '../src/core/index.js';
import { game, windy, place, tick, level, ladder } from './fixtures/levels.js';

test('wind phases, displacement, events and wall collision', () => {
  const state = game(windy);
  const p = place(state, 4);
  const x = p.x;
  tick(state, '', 77);
  assert.equal(state.wind.phase, 'calm');
  tick(state);
  assert.equal(state.wind.phase, 'warn');
  tick(state, '', 35);
  assert.equal(state.wind.t, 35);
  tick(state, '', 36);
  assert.equal(p.x, x + 126);
  assert.equal(p.vx, 0);
  tick(state);
  assert.equal(state.wind.phase, 'calm');
  assert.deepEqual(drainEvents(state).filter(e => /wind|gust/i.test(e.type)).map(e => e.type),
    ['windWarn', 'gust', 'gustEnding', 'windCalm']);

  const wall = game(level(['.S.#..>', '#######'], { mechanics: ['wind'], wind: { offset: 114 } }));
  place(wall, 2, 0);
  tick(wall, '', 10);
  assert.equal(wall.player.x, 80);
});

test('wind cannot move a player attached to a ladder', () => {
  const state = game(level(ladder.rows, { mechanics: ['wind'], wind: { offset: 114 } }));
  const p = place(state, 4, 3);
  tick(state, 'U');
  tick(state, '', 10);
  assert.equal(p.climbing, true);
  assert.equal(p.x, 136);
});

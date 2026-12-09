import test from 'node:test';
import assert from 'node:assert/strict';
import { drainEvents } from '../src/core/index.js';
import { game, ladder, place, tick, until } from './fixtures/levels.js';

test('snap, climb to top, step events, walk off, descend and leave sideways', () => {
  const state = game(ladder);
  const p = place(state, 4, 3, 11);
  tick(state, 'U');
  assert.equal(p.climbing, false);
  place(state, 4, 3, -10);
  tick(state, 'U');
  assert.equal(p.climbing, true);
  assert.equal(p.x, 136);
  const y = p.y;
  tick(state, '', 9);
  assert.equal(p.y, y);
  until(state, s => s.player.grounded && !s.player.climbing, 'U');
  assert.equal(p.y, 4);
  tick(state, 'R');
  assert.equal(p.grounded, true);
  tick(state, 'D', 2);
  assert.equal(p.climbing, true);
  tick(state, 'L');
  assert.equal(p.y, 4);
  assert.equal(p.climbing, false);
  tick(state, 'D', 20);
  assert.equal(p.climbing, true);
  tick(state, 'R');
  assert.equal(p.climbing, false);
  assert.equal(p.grounded, false);
  const events = drainEvents(state);
  for (const type of ['climbStart', 'climbStep', 'climbEnd']) assert.ok(events.some(e => e.type === type));
});

for (const [delay, grabs] of [[0, true], [5, true], [6, false]]) {
  test('falling ladder input buffer after ' + delay + ' frames', () => {
    const state = game(ladder);
    const p = place(state, 1, 0);
    p.grounded = false;
    tick(state, 'D');
    tick(state, '', Math.max(0, delay - 1));
    place(state, 4, 1);
    p.vy = 120;
    tick(state, delay ? '' : 'D');
    assert.equal(p.climbing, grabs);
    if (grabs) assert.equal(p.vy, 0);
  });
}

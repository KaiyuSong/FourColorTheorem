import test from 'node:test';
import assert from 'node:assert/strict';
import { PHYS as P, drainEvents } from '../src/core/index.js';
import { game, tick, level, until } from './fixtures/levels.js';

test('walk acceleration, opposed input, friction and wall bounds', () => {
  const state = game(level(['.S...#...>', '##########']));
  const p = state.player;
  const x = p.x;
  tick(state, 'LR', 5);
  assert.equal(p.x, x);
  tick(state, 'R', 4);
  assert.ok(p.vx < P.WALK_MAX);
  tick(state, 'R');
  assert.equal(p.vx, P.WALK_MAX);
  tick(state, '', 4);
  assert.equal(p.vx, 0);
  tick(state, 'R', 100);
  assert.equal(p.x + 16, 5 * 32);
  assert.equal(p.vx, 0);
  assert.ok(drainEvents(state).some(e => e.type === 'footstep'));
  tick(state, 'L', 100);
  assert.equal(p.x, 0);
});

test('air momentum ignores keys, terminal speed and landing speed threshold', () => {
  const rows = ['.S.......', '####.....', ...Array(21).fill('.........'), '#########'];
  const state = game(level(rows));
  until(state, s => !s.player.grounded, 'R');
  const p = state.player, speed = p.vx;
  tick(state, 'L');
  assert.equal(p.vx, speed - P.AIR_DRAG / 60);
  assert.ok(p.vy > 0);
  until(state, s => s.player.vy === P.FALL_MAX);
  until(state, s => s.player.grounded);
  assert.equal(drainEvents(state).find(e => e.type === 'land').speed, P.FALL_MAX);

  const low = game(level(['S........', '##.......', '.........', '#########']));
  until(low, s => s.player.y === 68, 'R');
  assert.equal(drainEvents(low).find(e => e.type === 'land').speed, 480);
  const shallow = game(level(['S....', '#####']));
  shallow.player.y -= 4;
  tick(shallow, '', 8);
  assert.equal(drainEvents(shallow).some(e => e.type === 'land'), false);
});

for (const [surface, gap, drop, crosses] of [['#', 2, 1, false], ['~', 2, 1, true], ['~', 1, 0, false]]) {
  test('crossing ' + [surface, gap, drop].join('/'), () => {
    const row = 'S.............';
    const cliff = surface.repeat(7) + '.'.repeat(7);
    const far = '.'.repeat(7 + gap) + '#'.repeat(7 - gap);
    const rows = drop ? [row, cliff, far, '..............', '..............', '##############']
      : [row, cliff.slice(0, 7 + gap) + far.slice(7 + gap), '..............', '##############'];
    const state = game(level(rows));
    until(state, s => s.player.grounded && (s.player.x >= 7 * 32 || s.player.y > 4), 'R');
    assert.equal(state.player.y, crosses ? 36 : (rows.length - 1) * 32 - 28);
  });
}

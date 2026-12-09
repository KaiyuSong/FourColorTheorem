import test from 'node:test';
import assert from 'node:assert/strict';
import { lintLevel } from '../scripts/lint-levels.mjs';
import { level } from './fixtures/levels.js';

function map(cells = {}, options = {}) {
  const rows = Array.from({ length: 20 }, (_, y) => Array(40).fill(y === 19 ? '#' : '.'));
  for (const [coord, ch] of Object.entries({ '1,18': 'S', '34,18': 'L', '38,18': '>', ...cells })) {
    const [x, y] = coord.split(',').map(Number);
    rows[y][x] = ch;
  }
  return level(rows.map(row => row.join('')), options);
}

test('lint baseline, spawn requirement and nocoin route', () => {
  const result = lintLevel(map());
  assert.deepEqual(result.errors, []);
  assert.equal(result.reachable, true);
  assert.equal(result.nocoin, true);
  assert.equal(result.landingDistance, 4);
  assert.match(lintLevel(map({ '1,18': '.' })).errors.join(), /one S/);
  const blocked = lintLevel(map({ '20,18': 'c' }));
  assert.equal(blocked.reachable, true);
  assert.equal(blocked.nocoin, false);
  assert.match(blocked.errors.join(), /nocoin/);
});

test('bottomless pits within three tiles of S, L or K are errors', () => {
  const cells = { '14,18': 'K' };
  for (const [name, x] of [['S', 1], ['L', 34], ['K', 14]]) {
    const pit = (x + (name === 'S' ? -1 : 3)) + ',19';
    const result = lintLevel(map({ ...cells, [pit]: '.' }));
    assert.match(result.errors.join('\n'), new RegExp('Bottomless pit near ' + name));
  }
});

test('spawn safety permits a supported drop and a pit behind a wall', () => {
  const result = lintLevel(map({
    '1,17': 'S', '1,18': '#', '2,18': '#',
    '0,17': '#', '0,19': '.',
  }));
  assert.deepEqual(result.errors, []);
});

test('landing distance and nearby unreachable pigment are checked separately', () => {
  assert.match(lintLevel(map({ '34,18': '.', '6,18': 'L' })).errors.join(), /exceeds 25/);
  const medium = lintLevel(map({ '34,18': '.', '21,18': 'L' }));
  assert.deepEqual(medium.errors, []);
  assert.match(medium.warnings.join(), /exceeds 12/);
  assert.match(lintLevel(map({ '34,16': 'c' })).errors.join(), /Unreachable coin near L/);
});

test('adjacent fire, mixed fire groups and robot phase deadlock', () => {
  assert.match(lintLevel(map({ '20,18': 'D', '21,18': 'F' })).errors.join(), /horizontally adjacent/);
  assert.match(lintLevel(map({ '20,18': 'D', '18,18': 'F', '22,18': 'f' })).errors.join(), /both A and B/);
  assert.match(lintLevel(map({ '20,18': 'D', '21,18': '|', '22,18': 'R', '23,18': '|' })).errors.join(), /Phase deadlock/);
});

test('default wind + fire A has three valid windows per half; fire on another row is unrelated', () => {
  const result = lintLevel(map({ '20,18': 'D', '18,18': 'F', '22,16': 'f', '22,17': '#' }, { mechanics: ['wind'] }));
  assert.deepEqual(result.errors, []);
  assert.equal(result.phases, true);
  assert.deepEqual(result.phaseWindows, [{ tx: 20, ty: 18, groups: ['A'], windows: [3, 3] }]);
});

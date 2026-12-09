import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLevel, TILE_KIND as K, WIND_DEFAULTS } from '../src/core/index.js';
import { game, level } from './fixtures/levels.js';

test('parse tiles, ladder segments, scan order and IDs', () => {
  const def = level(['SH.H..K....>', 'cH1H~DFfLRR>', '####234#####'], { mechanics: ['wind'], wind: { dir: -1 } });
  const data = parseLevel(def);
  assert.equal(data.def, def);
  assert.deepEqual([...data.kind.slice(12, 24)], [0, K.LADDER, K.GROUND, K.LADDER, K.ICE, K.DOOR, 0, 0, 0, 0, 0, K.FLAG]);
  assert.equal(data.color[14], 1);
  assert.deepEqual([...data.ladderTop].flatMap((v, i) => v ? [i] : []), [1, 3]);
  assert.deepEqual(data.landing, { tx: 8, ty: 1 });
  assert.deepEqual(data.checkpoint, { tx: 6, ty: 0 });
  assert.deepEqual(data.wind, { ...WIND_DEFAULTS, dir: -1 });
  const state = game(def);
  assert.deepEqual(state.fires.map(f => [f.id, f.group]), [['f0', 'A'], ['f1', 'B']]);
  assert.deepEqual(state.robots.map(r => r.id), ['r0', 'r1']);
  assert.equal(state.doors[0].id, 'd0');
  assert.deepEqual(state.coins[0], { id: 'L1:c0,1', tx: 0, ty: 1, x: 16, y: 48, collected: false, banked: false });
});

test('robot segments stop at walls, cliffs, marks and edges', () => {
  const def = level(['SR.#R..R|.R.', '######.#####']);
  const { robots } = game(def);
  assert.deepEqual(robots.map(r => [r.minX, r.maxX]), [[0, 74], [128, 170], [224, 234], [288, 362]]);
  assert.equal(robots[2].dir, -1);
});

test('malformed rows report invalid maps', () => {
  assert.throws(() => parseLevel(level(['S', '..'])), /equally/);
  assert.throws(() => parseLevel(level(['?S'])), /Unknown/);
  assert.throws(() => parseLevel(level(['SS'])), /one S/);
  assert.throws(() => parseLevel(level(['..'])), /one S/);
});

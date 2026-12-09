import assert from 'node:assert/strict';
import { test } from 'node:test';
import levels from '../src/levels/index.js';
import { lintLevel } from '../scripts/lint-levels.mjs';

const seenIds = new Set();
for (const [index, level] of levels.entries()) {
  test('level ' + (index + 1) + ' passes lint', () => {
    assert.deepEqual(lintLevel(level, { seenIds }).errors, []);
  });
}

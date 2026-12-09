import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import levels from '../src/levels/index.js';
import { advanceLevel, createGame, createReplayDriver, drainEvents, runReplay, step } from '../src/core/index.js';

const directory = new URL('./replays/', import.meta.url);
const files = readdirSync(directory).filter(file => file.endsWith('.json'));
const load = file => JSON.parse(readFileSync(new URL(file, directory), 'utf8'));

test('every level has an all-crystal replay and a zero-crystal replay', () => {
  for (const [index] of levels.entries()) {
    const level = index + 1;
    for (const [suffix, coins] of [['', 'all'], ['-nocoin', 0]]) {
      const replay = load('level' + level + suffix + '.json');
      assert.equal(replay.level, level);
      assert.equal(replay.expect.coins, coins);
      assert.equal(replay.expect.event, 'levelComplete');
    }
  }
});

function playFrameByFrame(replay) {
  const state = createGame(levels, { startLevel: replay.level - 1 });
  const driver = createReplayDriver(replay);
  const events = drainEvents(state);
  while (state.phase === 'playing' && state.frame < replay.expect.maxFrames) {
    const input = driver.nextInput(state);
    assert.ok(input, driver.error ?? 'Replay ended before the flag');
    step(state, input);
    events.push(...drainEvents(state));
  }
  assert.equal(state.phase, 'levelComplete');
  return { state, events };
}

for (const file of files) {
  test(file + ' completes successfully', () => {
    const replay = load(file);
    const collectAll = replay.expect.coins === 'all';
    const { trace, ...result } = runReplay(levels, replay, { trace: collectAll });
    assert.ok(result.ok, result.reason);
    const complete = result.events.at(-1);
    assert.equal(complete.type, 'levelComplete');
    assert.equal(complete.levelIndex, replay.level - 1);
    assert.equal(complete.quick, false);
    if (collectAll) {
      const pickups = trace.slice(0, -1).flatMap(frame => frame.events.filter(event => event.type === 'coin'));
      assert.equal(pickups.length, result.stats.coinsTotal);
    }
    if (file === 'level1.json' || file === 'level5.json') {
      const { state, events } = playFrameByFrame(replay);
      assert.deepEqual({ ok: true, frames: state.frame, events, stats: state.stats }, result);
      if (file === 'level5.json') {
        advanceLevel(state);
        assert.equal(state.phase, 'victory');
        assert.deepEqual(drainEvents(state), [{ type: 'victory' }]);
      }
    }
  });
}

import { readFile } from 'node:fs/promises';
import { runReplay } from '../src/core/index.js';
import { loadLevelDefs } from './lint-levels.mjs';

async function main([file, ...args]) {
  if (!file || args.some(arg => arg !== '--trace')) throw new Error('Usage: node scripts/replay.mjs <replay.json> [--trace]');
  const replay = JSON.parse(await readFile(file, 'utf8'));
  const trace = args.includes('--trace');
  const result = runReplay(await loadLevelDefs(), replay, { trace });
  if (trace) for (const frame of result.trace) console.log(JSON.stringify(frame));
  console.log(JSON.stringify({ ok: result.ok, frames: result.frames, stats: result.stats, reason: result.reason }));
  if (!result.ok) process.exitCode = 1;
}

main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1; });

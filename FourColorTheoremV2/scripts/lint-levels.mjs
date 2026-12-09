import { pathToFileURL } from 'node:url';
import { existsSync } from 'node:fs';
import { TILE, TILE_KIND as K } from '../src/core/constants.js';
import { LEGEND, parseLevel } from '../src/core/level-parse.js';
import { kindAt, isSolid, isLadderTop, tile } from '../src/core/collide.js';
import { createRobots, stepRobots } from '../src/core/robots.js';
import { windAt, fireAt } from '../src/core/hazards.js';

const supported = (level, x, y) => isSolid(kindAt(level, x, y + 1)) || isLadderTop(level, x, y + 1);
const key = (x, y) => x + ',' + y;
const label = ({ tx, ty }) => '(' + tx + ',' + ty + ')';
const entry = new URL('../src/levels/index.js', import.meta.url);

export async function loadLevelDefs() {
  if (!existsSync(entry)) throw new Error('Missing src/levels/index.js. Add the level definitions before running this command.');
  return (await import(entry.href)).default;
}

function search(level, start, blockCoins = false) {
  const distance = new Map(), visited = new Set();
  const { rows } = level.def;
  const open = (x, y) => x >= 0 && x < level.width && y >= 0 && y < level.height
    && !isSolid(kindAt(level, x, y)) && (!blockCoins || rows[y][x] !== 'c');
  const ladder = (x, y) => kindAt(level, x, y) === K.LADDER;
  const queue = [[start.tx, start.ty, 0]];
  for (let i = 0; i < queue.length; i++) {
    let [x, y, steps] = queue[i];
    while (open(x, y) && !ladder(x, y) && !supported(level, x, y)) {
      visited.add(key(x, y));
      y++;
    }
    const id = key(x, y);
    if (!open(x, y) || distance.has(id)) continue;
    distance.set(id, steps);
    visited.add(id);
    queue.push([x - 1, y, steps + 1], [x + 1, y, steps + 1]);
    if (ladder(x, y) && (ladder(x, y - 1) || isLadderTop(level, x, y))) queue.push([x, y - 1, steps + 1]);
    if (ladder(x, y) || ladder(x, y + 1)) queue.push([x, y + 1, steps + 1]);
  }
  return { visited, flagDistance: Math.min(...level.flags.map(({ tx, ty }) => distance.get(key(tx, ty)) ?? Infinity)) };
}

function clearRow(level, anchor, x, y) {
  if (y !== anchor.ty || Math.abs(x - anchor.tx) > 2) return false;
  for (let between = Math.floor(Math.min(x, anchor.tx)) + 1; between < Math.max(x, anchor.tx); between++) {
    if (isSolid(kindAt(level, between, y))) return false;
  }
  return true;
}

function robotNearRange(robot, { tx, ty }, padding) {
  return tile(robot.y) === ty
    && (tx + padding + 1) * TILE > robot.minX + robot.w / 2
    && (tx - padding) * TILE <= robot.maxX + robot.w / 2;
}

function phaseWindows(level, robots, anchors, errors) {
  const samples = anchors.map(anchor => {
    const groups = [...new Set(level.spawns.fires.filter(f => clearRow(level, anchor, f.tx, f.ty)).map(f => f.group))];
    if (groups.length === 2) errors.push('Phase deadlock at ' + label(anchor) + ': both A and B fires');
    return { ...anchor, groups, windows: [0, 0], run: 0 };
  });
  const robotEvents = [];
  for (let frame = 0; frame < 1200; frame++) {
    const half = Math.floor(frame / 600);
    const gust = level.wind && windAt(level.wind, frame).phase === 'gust';
    const hotA = level.fire && fireAt(level.fire, frame, 'A').phase === 'on';
    const hotB = level.fire && fireAt(level.fire, frame, 'B').phase === 'on';
    for (const sample of samples) {
      const safe = !gust && !(hotA && sample.groups.includes('A')) && !(hotB && sample.groups.includes('B'))
        && !robots.some(robot => clearRow(level, sample, (robot.x + robot.w / 2) / TILE - 0.5, tile(robot.y)));
      sample.run = safe ? sample.run + 1 : 0;
      if (sample.run === 30) sample.windows[half]++;
      if (frame % 600 === 599) {
        // A continuously safe half has ample time for multiple independent crossings.
        if (sample.run === 600) sample.windows[half] = 2;
        sample.run = 0;
      }
    }
    stepRobots(level, robots, robotEvents);
    robotEvents.length = 0;
  }
  for (const sample of samples) {
    if (sample.windows.some(count => count < 2)) errors.push('Phase deadlock at ' + label(sample) + ': windows ' + sample.windows.join('/'));
  }
  return samples.map(({ run, ...sample }) => sample);
}

/** @param {import('../src/core/types.js').LevelDef} def
 * @param {{final?:boolean,seenIds?:Set<string>}} [options] */
export function lintLevel(def, { final = def.colorKey === 'all', seenIds } = {}) {
  const errors = [], warnings = [];
  const result = { errors, warnings, reachable: false, nocoin: false, phases: false, phaseWindows: [], landingDistance: null };
  const { rows } = def;
  if (rows.length !== 20) errors.push('Expected 20 rows');
  const width = rows[0]?.length;
  if (final ? !(width >= 40 && width <= 60) : width !== 40) errors.push('Invalid level width');
  if (rows.some(row => row.length !== width)) errors.push('Rows must have equal widths');
  if (rows.some(row => [...row].some(ch => !LEGEND.includes(ch)))) errors.push('Invalid map character');
  if (seenIds?.has(def.id)) errors.push('Duplicate level id: ' + def.id);
  seenIds?.add(def.id);
  if ([...(def.note ?? '')].length > 25 || !def.noteEn?.trim()) errors.push('Expected note of at most 25 characters and nonempty noteEn');
  if (rows[0] && /[HDR|cFfSLK>]/.test(rows[0])) errors.push('Row 0 must have no entities');
  const markers = rows.join('');
  const count = ch => [...markers].filter(c => c === ch).length;
  if (count('S') !== 1) errors.push('Expected exactly one S');
  if (final ? count('L') > 1 : count('L') !== 1) errors.push('Invalid L count');
  if (count('K') > 1) errors.push('Expected at most one K');
  if (!count('>')) errors.push('Expected a flag');
  if (def.fire != null && !/[Ff]/.test(markers)) errors.push('Fire parameters require F/f');
  if (def.wind != null && !def.mechanics?.includes('wind')) errors.push('Wind parameters require the wind mechanic');
  if (errors.length) return result;

  const level = parseLevel(def);
  const { start, landing, checkpoint, flags, spawns } = level;
  if (flags.some((f, i) => f.tx !== flags[0].tx || f.ty !== flags[0].ty + i)) errors.push('Flags must form a continuous vertical strip');

  const robots = createRobots(level);
  const anchors = [...spawns.doors];
  for (let ty = 0; ty < level.height; ty++) {
    if (/~{9}/.test(rows[ty])) warnings.push('Ice run exceeds 8 tiles in row ' + ty);
    for (let tx = 0; tx < width; tx++) {
      const ch = rows[ty][tx], cell = { tx, ty };
      const below = kindAt(level, tx, ty + 1);
      if (/[DRFf]/.test(ch) && !isSolid(below)) errors.push(ch + ' requires solid support at ' + label(cell));
      if (ch === 'D') {
        if (/[Ff]/.test((rows[ty][tx - 1] ?? '') + (rows[ty][tx + 1] ?? ''))) errors.push('Fire horizontally adjacent to D at ' + label(cell));
        if (below === K.ICE) warnings.push('Ice below D at ' + label(cell));
      }
      if (ch !== 'H') continue;
      const top = isLadderTop(level, tx, ty);
      const bottom = below !== K.LADDER;
      if (top) anchors.push({ tx, ty: ty - 1 });
      if (bottom) anchors.push(cell);
      if ((top || bottom) && (spawns.fires.some(f => f.ty === ty && Math.abs(f.tx - tx) <= 2)
          || robots.some(robot => robotNearRange(robot, cell, 2)))) warnings.push('Hazard near ladder end at ' + label(cell));
    }
  }

  const searchStart = search(level, start);
  result.reachable = Number.isFinite(searchStart.flagDistance);
  result.nocoin = Number.isFinite(search(level, start, true).flagDistance);
  if (!result.nocoin) errors.push('S cannot reach flag with coins treated as walls (nocoin)');
  for (const [name, cell] of [['S', start], ['L', landing], ['K', checkpoint]]) {
    if (!cell) continue;
    const { tx, ty } = cell;
    const safeStand = x => x >= 0 && x < width && !isSolid(kindAt(level, x, ty))
      && supported(level, x, ty) && kindAt(level, x, ty + 1) !== K.ICE;
    if (!supported(level, tx, ty)) errors.push(name + ' requires support at ' + label(cell));
    for (const direction of [-1, 1]) {
      for (let offset = 1; offset <= 3; offset++) {
        const x = tx + offset * direction;
        if (x < 0 || x >= width || isSolid(kindAt(level, x, ty))) break;
        let y = ty;
        while (y < level.height && !supported(level, x, y)) y++;
        if (y === level.height) errors.push('Bottomless pit near ' + name + ' at ' + label(cell) + ' via ' + label({ tx: x, ty }));
      }
    }
    if (!safeStand(tx) || !(safeStand(tx - 1) || safeStand(tx + 1))) {
      const findings = level.wind || def.mechanics?.includes('ice') ? warnings : errors;
      findings.push(name + ' needs a non-ice standing surface at least 2 tiles wide');
    }
    if (spawns.fires.some(f => clearRow(level, cell, f.tx, f.ty))) errors.push('Fire too close to ' + name);
    if (robots.some(robot => robotNearRange(robot, cell, 1))) errors.push('Robot patrol too close to ' + name);
    const distance = name === 'S' ? searchStart.flagDistance : search(level, cell).flagDistance;
    if (!Number.isFinite(distance)) errors.push(name + ' cannot reach flag');
    if (name === 'L' && !final) {
      result.landingDistance = distance;
      if (distance > 25) errors.push('L→> exceeds 25 steps');
      else if (distance > 12) warnings.push('L→> exceeds 12 steps');
    }
  }
  for (const coin of spawns.coins) {
    const reachable = searchStart.visited.has(key(coin.tx, coin.ty));
    if (!reachable) {
      warnings.push('Unreachable coin at ' + label(coin));
      if (landing && Math.abs(landing.tx - coin.tx) + Math.abs(landing.ty - coin.ty) <= 3) {
        errors.push('Unreachable coin near L at ' + label(coin));
      }
    }
    if (!Number.isFinite(search(level, coin).flagDistance)) warnings.push('Coin cannot return to flag at ' + label(coin));
  }
  const before = errors.length;
  result.phaseWindows = phaseWindows(level, robots, anchors, errors);
  result.phases = errors.length === before;
  return result;
}

async function main() {
  const defs = await loadLevelDefs();
  const seenIds = new Set();
  for (const [index, def] of defs.entries()) {
    const result = lintLevel(def, { final: index === 4, seenIds });
    const counts = ['c', 'R', 'D', '[Ff]'].map(pattern => [...def.rows.join('').matchAll(new RegExp(pattern, 'g'))].length);
    const [coins, robots, doors, fires] = counts;
    const yes = value => value ? 'yes' : 'no';
    console.log('level' + (index + 1), result.errors.length ? 'ERROR' : 'OK', ' coins=' + coins,
      'robots=' + robots, 'doors=' + doors, 'fires=' + fires, 'reachable=' + yes(result.reachable),
      'nocoin=' + yes(result.nocoin), 'phases=' + (result.phases ? 'ok' : 'fail'),
      ...(result.landingDistance === null ? [] : ['L→>=' + result.landingDistance]));
    for (const warning of result.warnings) console.warn('  warning: ' + warning);
    for (const error of result.errors) console.error('  error: ' + error);
    if (result.errors.length) process.exitCode = 1;
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}

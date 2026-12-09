import { TILE, DT, PHYS } from './constants.js';
import { kindAt, isSolid, isLadderTop, feet } from './collide.js';

/** @param {import('./types.js').LevelData} level @returns {import('./types.js').Robot[]} */
export function createRobots(level) {
  return level.spawns.robots.map((cell, index) => {
    const { tx, ty } = cell;
    const walkable = x => x >= 0 && x < level.width && level.def.rows[ty][x] !== '|'
      && !isSolid(kindAt(level, x, ty))
      && (isSolid(kindAt(level, x, ty + 1)) || isLadderTop(level, x, ty + 1));
    let left = tx, right = tx;
    while (walkable(left - 1)) left--;
    while (walkable(right + 1)) right++;
    const w = 22, h = 24;
    const x = feet(cell).x - w / 2, y = feet(cell).y - h;
    const minX = left * TILE, maxX = (right + 1) * TILE - w;
    return { id: 'r' + index, x, y, prevX: x, prevY: y, w, h, minX, maxX, spawnX: x,
      dir: right > tx ? 1 : -1, state: 'walk', t: 0 };
  });
}

/** @param {import('./types.js').Robot[]} robots */
export function stepRobots(level, robots, events) {
  const speed = level.def.robotSpeed ?? PHYS.ROBOT_SPEED;
  for (const robot of robots) {
    robot.prevX = robot.x;
    robot.prevY = robot.y;
    if (robot.state === 'warn') {
      if (++robot.t === PHYS.ROBOT_WARN) {
        robot.dir = robot.dir === 1 ? -1 : 1;
        robot.state = 'walk';
        robot.t = 0;
        events.push({ type: 'robotTurn', id: robot.id });
      }
      continue;
    }
    robot.x = Math.max(robot.minX, Math.min(robot.maxX, robot.x + robot.dir * speed * DT));
    if (robot.x === (robot.dir === 1 ? robot.maxX : robot.minX)) {
      robot.state = 'warn';
      robot.t = 0;
      events.push({ type: 'robotTurnWarn', id: robot.id });
    } else robot.t++;
  }
}

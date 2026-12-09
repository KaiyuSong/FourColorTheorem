import { DT, PHYS as P, TILE, TILE_KIND as K } from './constants.js';
import { PLAYER_W, PLAYER_H, cellX, tile, kindAt, isLadderTop,
  playerBox, tileBox, overlaps, support, moveX, moveY, ladderAt } from './collide.js';

export const EMPTY_INPUT = Object.freeze({ left: false, right: false, up: false, down: false, action: false });
const approach = (v, target, delta) => v < target ? Math.min(target, v + delta) : Math.max(target, v - delta);

/** @param {import('./types.js').Point} feet @returns {import('./types.js').Player} */
export function createPlayer(level, feet, invuln) {
  const x = feet.x - PLAYER_W / 2, y = feet.y - PLAYER_H;
  const contact = support(level, { x, y });
  return { x, y, prevX: x, prevY: y, vx: 0, vy: 0, facing: 1, anim: 'idle', animT: 0,
    grounded: contact.grounded, climbing: false, onIce: contact.onIce, hidden: false,
    invuln, walkDist: 0, climbDist: 0, grabBuffer: 0, doorBuffer: 0 };
}

export function animate(p, anim) {
  if (p.anim === anim) p.animT++;
  else {
    p.anim = anim;
    p.animT = 0;
  }
}

function tryDoor(state) {
  const p = state.player;
  if (p.climbing || !p.doorBuffer || !support(state.level, p).grounded) return false;
  const door = state.doors.find(door => Math.abs(p.x + PLAYER_W / 2 - cellX(door.tx)) <= P.DOOR_SNAP
    && overlaps(playerBox(p), tileBox(door)));
  if (!door) return false;
  p.x = cellX(door.tx) - PLAYER_W / 2;
  p.vx = 0;
  p.doorBuffer = 0;
  door.occupied = p.hidden = true;
  animate(p, 'doorIn');
  state.events.push({ type: 'doorEnter', doorId: door.id });
  return true;
}

function stepDoor(state, action) {
  const p = state.player;
  if (p.anim === 'hidden') {
    if (action) {
      animate(p, 'doorOut');
      state.events.push({ type: 'doorExit', doorId: state.doors.find(door => door.occupied).id });
    } else animate(p, 'hidden');
  } else if (++p.animT >= P.DOOR_TRANS) {
    if (p.anim === 'doorIn') animate(p, 'hidden');
    else {
      animate(p, 'idle');
      p.hidden = false;
      for (const door of state.doors) door.occupied = false;
    }
  }
}

function startClimb(state, input) {
  const { player: p, level } = state;
  const contact = support(level, p);
  const crossed = ladderAt(level, p);
  const ladder = (input.down && contact.ladder) || crossed;
  if (!ladder || Math.abs(p.x + PLAYER_W / 2 - cellX(ladder.tx)) > P.LADDER_SNAP) return false;
  if (!(input.down && contact.ladder || input.up && crossed || !contact.grounded && p.grabBuffer && crossed)) return false;
  p.x = cellX(ladder.tx) - PLAYER_W / 2;
  p.vx = p.vy = 0;
  p.climbing = true;
  p.grounded = p.onIce = false;
  state.events.push({ type: 'climbStart' });
  animate(p, 'climb');
  return true;
}

function endClimb(state) {
  state.player.climbing = false;
  state.events.push({ type: 'climbEnd' });
}

function stepClimb(state, input, horizontal) {
  const { level, player: p, events } = state;
  const tx = tile(p.x + PLAYER_W / 2);
  const bottom = p.y + PLAYER_H;
  const ty = tile(bottom);
  if (horizontal) {
    if (isLadderTop(level, tx, ty) && bottom - ty * TILE <= 6) p.y = ty * TILE - PLAYER_H;
    endClimb(state);
    return false;
  }

  const dy = (Number(input.down) - Number(input.up)) * P.CLIMB_SPEED * DT;
  const oldY = p.y;
  const blocked = moveY(level, p, dy, false);
  const top = dy < 0 && isLadderTop(level, tx, ty) && p.y + PLAYER_H <= ty * TILE;
  if (top) p.y = ty * TILE - PLAYER_H;
  const distance = p.climbDist + Math.abs(p.y - oldY);
  if (Math.floor(distance / 24) > Math.floor(p.climbDist / 24)) events.push({ type: 'climbStep' });
  p.climbDist = distance;
  if (top || blocked || dy > 0 && kindAt(level, tx, tile(p.y + PLAYER_H - 1)) !== K.LADDER) {
    endClimb(state);
    const contact = support(level, p);
    p.grounded = contact.grounded;
    p.onIce = contact.onIce;
    animate(p, p.grounded ? 'idle' : 'fall');
  } else animate(p, 'climb');
  return true;
}

function walk(state, input, horizontal) {
  const { player: p, level } = state;
  const before = support(level, p, !input.down);
  if (before.grounded) {
    const opposite = horizontal * p.vx < 0;
    const max = before.onIce ? P.ICE_MAX : P.WALK_MAX;
    const friction = before.onIce ? P.ICE_FRICTION : P.WALK_FRICTION;
    const accel = before.onIce ? (opposite ? P.ICE_TURN : P.ICE_ACCEL) : P.WALK_ACCEL;
    p.vx = approach(p.vx, max * horizontal, DT * (horizontal ? accel : friction));
  } else p.vx = approach(p.vx, 0, P.AIR_DRAG * DT);

  const oldX = p.x;
  if (moveX(level, p, p.vx * DT)) p.vx = 0;
  const walked = Math.abs(p.x - oldX);
  if (state.wind?.phase === 'gust') moveX(level, p, level.wind.push * state.wind.dir * DT);

  const contact = support(level, p, !input.down);
  if (!contact.grounded || p.vy > 0) {
    const speed = Math.min(p.vy + P.GRAVITY * DT, P.FALL_MAX);
    const blocked = moveY(level, p, speed * DT, !input.down);
    p.vy = blocked ? 0 : speed;
    if (blocked && speed >= 240) state.events.push({ type: 'land', speed });
  } else {
    // Snap the 1px support probe to its surface.
    p.y = tile(p.y + PLAYER_H + 1) * TILE - PLAYER_H;
    p.vy = 0;
  }
  const after = support(level, p, !input.down);
  p.grounded = after.grounded;
  p.onIce = after.onIce;
  if (p.grounded && before.grounded) {
    const distance = p.walkDist + walked;
    if (Math.floor(distance / 40) > Math.floor(p.walkDist / 40)) {
      state.events.push({ type: 'footstep', surface: after.onIce ? 'ice' : 'ground' });
    }
    p.walkDist = distance;
  }
  const slide = p.onIce && Math.abs(p.vx) > 20 && horizontal * p.vx <= 0;
  animate(p, !p.grounded ? 'fall' : slide ? 'slide' : p.vx ? 'walk' : 'idle');
}

/** @param {import('./types.js').GameState} state @param {import('./types.js').InputState} input */
export function stepPlayer(state, input, action) {
  const p = state.player;
  p.prevX = p.x;
  p.prevY = p.y;
  if (p.hidden) {
    stepDoor(state, action);
    return;
  }
  if (input.up || input.down) p.grabBuffer = P.GRAB_BUFFER;
  if (action) p.doorBuffer = P.DOOR_BUFFER;
  const horizontal = Number(input.right) - Number(input.left);
  if (horizontal) p.facing = horizontal;
  if (p.climbing) {
    if (!stepClimb(state, input, horizontal)) walk(state, input, horizontal);
  } else if (!startClimb(state, input) && !tryDoor(state)) {
    walk(state, input, horizontal);
    if (p.grounded || !startClimb(state, input)) tryDoor(state);
  }
  if (!input.up && !input.down) p.grabBuffer = Math.max(0, p.grabBuffer - 1);
  if (!action) p.doorBuffer = Math.max(0, p.doorBuffer - 1);
}

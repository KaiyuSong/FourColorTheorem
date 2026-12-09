import { TILE, TILE_KIND as K } from './constants.js';

export const PLAYER_W = 16, PLAYER_H = 28;
export const cellX = tx => tx * TILE + TILE / 2;
export const feet = ({ tx, ty }) => ({ x: cellX(tx), y: (ty + 1) * TILE });
export const tile = value => Math.floor(value / TILE);
const lastTile = edge => Math.ceil(edge / TILE) - 1;

/** @typedef {{x:number,y:number,w:number,h:number}} Box */
/** @param {Box} a @param {Box} b */
export function overlaps(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export const tileBox = ({ tx, ty }) => ({ x: tx * TILE, y: ty * TILE, w: TILE, h: TILE });
export const playerBox = p => ({ x: p.x, y: p.y, w: PLAYER_W, h: PLAYER_H });
export function kindAt(level, tx, ty) {
  if (tx < 0 || tx >= level.width || ty < 0 || ty >= level.height) return K.EMPTY;
  return level.kind[ty * level.width + tx];
}
export const isSolid = kind => kind === K.GROUND || kind === K.ICE;
export const isLadderTop = (level, tx, ty) => tx >= 0 && tx < level.width && level.ladderTop[ty * level.width + tx] === 1;

export function support(level, p, allowLadder = true) {
  const bottom = p.y + PLAYER_H, ty = tile(bottom + 1);
  let grounded = false, onIce = false, ladder = null;
  if (bottom > ty * TILE + 1e-8) return { grounded, onIce, ladder };
  for (let tx = tile(p.x); tx <= lastTile(p.x + PLAYER_W); tx++) {
    const kind = kindAt(level, tx, ty);
    if (isSolid(kind)) grounded = true;
    if (kind === K.ICE) onIce = true;
    if (allowLadder && isLadderTop(level, tx, ty)) {
      grounded = true;
      ladder = { tx, ty };
    }
  }
  return { grounded, onIce, ladder };
}

/** Sweep the leading edge along each axis to keep collision resolution independent of speed. */
export function moveX(level, p, dx) {
  const target = Math.max(0, Math.min(level.width * TILE - PLAYER_W, p.x + dx));
  let x = target;
  if (dx !== 0) {
    const right = dx > 0;
    const front = right ? PLAYER_W : 0;
    const first = right ? tile(p.x + front) : lastTile(p.x);
    const last = right ? lastTile(target + front) : tile(target);
    const dir = right ? 1 : -1;
    for (let tx = first; dir * tx <= dir * last; tx += dir) {
      let blocked = false;
      for (let ty = tile(p.y); ty <= lastTile(p.y + PLAYER_H); ty++) {
        if (isSolid(kindAt(level, tx, ty))) blocked = true;
      }
      if (blocked) {
        x = right ? tx * TILE - PLAYER_W : (tx + 1) * TILE;
        break;
      }
    }
  }
  p.x = x;
  return x !== target || dx < 0 && x === 0 || dx > 0 && x === level.width * TILE - PLAYER_W;
}

export function moveY(level, p, dy, allowLadder) {
  if (dy === 0) return false;
  const down = dy > 0, front = down ? PLAYER_H : 0, dir = down ? 1 : -1;
  const start = p.y + front, end = start + dy;
  const first = down ? tile(start) : lastTile(start);
  const last = tile(end);
  for (let ty = first; dir * ty <= dir * last; ty += dir) {
    for (let tx = tile(p.x); tx <= lastTile(p.x + PLAYER_W); tx++) {
      if (ty < 0 || isSolid(kindAt(level, tx, ty))
        || down && allowLadder && start <= ty * TILE && isLadderTop(level, tx, ty)) {
        p.y = down ? ty * TILE - PLAYER_H : (ty + 1) * TILE;
        return true;
      }
    }
  }
  p.y = Math.max(0, p.y + dy);
  return false;
}

export function ladderAt(level, p) {
  const cx = p.x + PLAYER_W / 2, tx = tile(cx);
  for (let ty = tile(p.y); ty <= lastTile(p.y + PLAYER_H); ty++) {
    if (kindAt(level, tx, ty) === K.LADDER) return { tx, ty };
  }
  return null;
}

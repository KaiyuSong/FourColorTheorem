import { createGame, step } from '../../src/core/index.js';

export function level(rows, props = {}) {
  return { id: 'fixture', name: 'Fixture', nameEn: 'Fixture', colorKey: 'moss',
    mechanics: [], note: 'Fixture', noteEn: 'Fixture', rows, ...props };
}
export const flat = level(['............', '............', '.S..c.D..L.>', '############']);
export const ladder = level(['............', '....H.......', '....H.......', '.S..H......>', '############']);
export const robot = level(['............', '............', '.S..|R.D.|.>', '############']);
export const fire = level(['............', '............', '.S..F...f..>', '############'], { mechanics: ['fire'] });
export const windy = level(flat.rows, { mechanics: ['wind'] });

export function tick(state, hold = '', frames = 1) {
  const input = { left: hold.includes('L'), right: hold.includes('R'), up: hold.includes('U'),
    down: hold.includes('D'), action: hold.includes('A') };
  for (let i = 0; i < frames; i++) step(state, input);
  return state;
}

export function place(state, tx, ty = 2, dx = 0) {
  const p = state.player;
  p.x = tx * 32 + 8 + dx;
  p.y = (ty + 1) * 32 - 28;
  p.vx = p.vy = 0;
  return p;
}

export function until(state, condition, hold = '', max = 300) {
  for (let i = 0; i < max; i++) {
    if (condition(state)) return i;
    tick(state, hold);
  }
  throw new Error('Condition failed at frame ' + state.frame);
}

export const game = (def = flat, opts) => createGame([def], opts);

export const TILE = 32, FPS = 60, DT = 1 / FPS;
export const TILE_KIND = Object.freeze({ EMPTY: 0, GROUND: 1, ICE: 2, LADDER: 3, DOOR: 4, FLAG: 5 });
export const COLOR_KEYS = Object.freeze(['level', 'moss', 'frost', 'wheat', 'ember']);
export const WIND_DEFAULTS = Object.freeze({ period: 150, warnFrames: 36, gustFrames: 36, push: 210, dir: 1, offset: 0 });
export const FIRE_DEFAULTS = Object.freeze({ period: 200, onFrames: 100, warnFrames: 36, offsetB: 100 });
export const PHYS = Object.freeze({
  WALK_MAX: 168, WALK_ACCEL: 2100, WALK_FRICTION: 3000,
  ICE_MAX: 336, ICE_ACCEL: 840, ICE_FRICTION: 480, ICE_TURN: 960,
  CLIMB_SPEED: 120, GRAVITY: 1800, FALL_MAX: 540, AIR_DRAG: 120,
  LADDER_SNAP: 10, GRAB_BUFFER: 5, DOOR_SNAP: 12, DOOR_BUFFER: 6, DOOR_TRANS: 12,
  ROBOT_SPEED: 64, ROBOT_WARN: 18, HITSTOP: 6, DYING: 45, RESPAWN_INVULN: 60,
  FALL_TRANS: 40, LIVES_START: 10, LIVES_MAX: 99,
});

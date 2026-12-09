// Horizontal follow camera with dead zone + exponential smoothing (plan §5.3).
export const VIEW_W = 960;

export function createCamera() {
  const cam = {
    x: 0,
    prevX: 0,
    /** Desired x for a player center. */
    target(px, levelPxW) {
      return clampCam(px - VIEW_W * 0.42, levelPxW);
    },
    /** @param {number} dt @param {number} px player center x (world) */
    update(dt, px, levelPxW) {
      cam.prevX = cam.x;
      const want = px - VIEW_W * 0.42;
      const d = want - cam.x;
      let goal = cam.x;
      if (d > 48) goal = want - 48; else if (d < -48) goal = want + 48;
      const k = 1 - Math.exp(-8 * dt);
      cam.x = clampCam(cam.x + (goal - cam.x) * k, levelPxW);
    },
    snap(px, levelPxW) {
      cam.x = cam.prevX = cam.target(px, levelPxW);
    },
    /** Interpolated x for rendering. */
    at(alpha) {
      return cam.prevX + (cam.x - cam.prevX) * alpha;
    },
  };
  return cam;
}

function clampCam(x, levelPxW) {
  const max = Math.max(0, levelPxW - VIEW_W);
  return x < 0 ? 0 : x > max ? max : x;
}

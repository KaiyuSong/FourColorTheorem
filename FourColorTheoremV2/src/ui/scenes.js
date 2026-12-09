// Scene stack (plan §5.4). Each scene:
// { name, wantsSim?, opaque?, enter?(), exit?(), update?(dt), render(ctx, alpha), key?(k), pointer?(x,y,type), event?(e) }

/** @param {() => void} [onChange] called on every stack change (main clears held keys) */
export function createScenes(renderer, onChange = () => {}) {
  /** @type {any[]} */
  const stack = [];

  const S = {
    stack,
    get top() { return stack[stack.length - 1] || null; },
    /** Replace the whole stack with `scene`, with a page-turn transition. */
    set(scene, { turn = true } = {}) {
      if (turn && stack.length) renderer.fx.pageTurn(renderer.snapshot());
      while (stack.length) { const s = stack.pop(); s.exit && s.exit(); }
      stack.push(scene);
      onChange();
      scene.enter && scene.enter();
    },
    push(scene) {
      stack.push(scene);
      onChange();
      scene.enter && scene.enter();
    },
    pop() {
      const s = stack.pop();
      onChange();
      if (s && s.exit) s.exit();
      const t = S.top;
      if (t && t.resume) t.resume();
      return s;
    },
    /** Remove a specific scene (if present). */
    remove(scene) {
      const i = stack.indexOf(scene);
      if (i >= 0) { stack.splice(i, 1); scene.exit && scene.exit(); }
    },
    has(name) { return stack.some((s) => s.name === name); },
    find(name) { return stack.find((s) => s.name === name) || null; },
    /** Simulation runs only while the top scene asks for it (overlays pause it). */
    wantsSim() { const t = S.top; return !!t && t.wantsSim === true; },
    update(dt) {
      for (const s of stack.slice()) if (s.update && (s === S.top || s.updateBelow !== false)) s.update(dt, s === S.top);
    },
    render(ctx, alpha) {
      // find lowest scene that must be drawn (last opaque from top)
      let start = 0;
      for (let i = stack.length - 1; i >= 0; i--) if (stack[i].opaque !== false) { start = i; break; }
      for (let i = start; i < stack.length; i++) stack[i].render(ctx, alpha, i === stack.length - 1);
    },
    key(k, ev) { const t = S.top; if (t && t.key) t.key(k, ev); },
    pointer(x, y, type) { const t = S.top; if (t && t.pointer) t.pointer(x, y, type); },
    event(e) { for (const s of stack.slice()) if (s.event) s.event(e); },
  };
  return S;
}

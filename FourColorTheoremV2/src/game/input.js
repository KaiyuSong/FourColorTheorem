// Keyboard → InputState (held) + named key presses for scenes/system keys (plan §5.1, P27).

const HOLD = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  Space: 'action', KeyE: 'action',
};

const NAMES = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  Enter: 'confirm', NumpadEnter: 'confirm', Space: 'space', KeyE: 'e',
  Escape: 'esc', KeyP: 'p', KeyR: 'r', KeyM: 'm', KeyC: 'c', F9: 'f9',
};

const NAV = new Set(['left', 'right', 'up', 'down']);
const PREVENT = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space']);

/**
 * @param {Window} target
 * @param {(name:string, ev:KeyboardEvent)=>void} onPress
 */
export function createInput(target, onPress) {
  /** pressed codes currently held */
  const down = new Set();
  const held = { left: false, right: false, up: false, down: false, action: false };

  function recompute() {
    held.left = held.right = held.up = held.down = held.action = false;
    for (const code of down) { const k = HOLD[code]; if (k) held[k] = true; }
  }

  target.addEventListener('keydown', (ev) => {
    if (PREVENT.has(ev.code)) ev.preventDefault();
    if (ev.code === 'F9') ev.preventDefault();
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const name = NAMES[ev.code] || 'other';
    // auto-repeat must not re-add a key dropped by clear() (scene change while the key is held)
    if (HOLD[ev.code] && !ev.repeat) { down.add(ev.code); recompute(); }
    if (ev.repeat && !NAV.has(name)) return;
    onPress(name, ev);
  }, { passive: false });

  target.addEventListener('keyup', (ev) => {
    if (down.delete(ev.code)) recompute();
  });

  const clear = () => { down.clear(); recompute(); };
  target.addEventListener('blur', clear);

  return {
    /** @returns {{left:boolean,right:boolean,up:boolean,down:boolean,action:boolean}} */
    snapshot() { return { left: held.left, right: held.right, up: held.up, down: held.down, action: held.action }; },
    clear,
  };
}

/** Empty input (paused / replay grace). */
export const NO_INPUT = Object.freeze({ left: false, right: false, up: false, down: false, action: false });

// Dev modes: ?debug=1 (hitboxes, C skip), ?replay=<name> (drive with tests/replays/<name>.json),
// ?record=1 (record inputs as RLE replay; F9 exports any time). Plan §4.1.

const TILE = 32;

/** @param {string} search location.search */
export function parseDevParams(search) {
  const q = new URLSearchParams(search || '');
  const replay = q.get('replay');
  return {
    debug: q.get('debug') === '1',
    replay: replay && /^[a-z0-9-]+$/.test(replay) ? replay : null,
    badReplayName: !!replay && !/^[a-z0-9-]+$/.test(replay),
    record: q.get('record') === '1',
  };
}

/** Fetch tests/replays/<name>.json relative to index.html. Never throws. */
export async function fetchReplay(name) {
  try {
    const res = await fetch(`tests/replays/${name}.json`, { cache: 'no-store' });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    return { ok: true, data: await res.json() };
  } catch (err) {
    return { ok: false, error: String(err && err.message || err) };
  }
}

export function holdString(inp) {
  return (inp.left ? 'L' : '') + (inp.right ? 'R' : '') + (inp.up ? 'U' : '') + (inp.down ? 'D' : '') + (inp.action ? 'A' : '');
}

/** RLE input recorder. Starts on levelStart, finishes on levelComplete. */
export function createRecorder() {
  let rec = null;
  const R = {
    get active() { return !!rec; },
    start(levelIndex, entry) {
      rec = { level: levelIndex + 1, entry: entry === 'fall' ? 'fall' : 'start', steps: [], frames: 0 };
    },
    push(inp) {
      if (!rec) return;
      const h = holdString(inp);
      const last = rec.steps[rec.steps.length - 1];
      if (last && last.hold === h) last.frames++;
      else rec.steps.push({ hold: h, frames: 1 });
      rec.frames++;
    },
    /** @returns {object|null} replay JSON */
    finish(description = 'recorded in browser') {
      if (!rec) return null;
      const out = {
        level: rec.level,
        entry: rec.entry,
        description,
        expect: { event: 'levelComplete', maxFrames: rec.frames + 240 },
        steps: rec.steps,
      };
      rec = null;
      return out;
    },
  };
  return R;
}

export function downloadJSON(obj, filename) {
  try {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  } catch (err) {
    console.warn('[record] download failed', err);
  }
}

/** Hitbox / phase overlay (screen space; camX = world→screen offset). */
export function drawDebug(ctx, state, camX, fps, extra = '') {
  if (!state || !state.level) return;
  ctx.save();
  ctx.translate(-camX, 0);
  ctx.lineWidth = 1;
  const p = state.player;
  ctx.strokeStyle = 'rgba(0,160,255,0.9)';
  ctx.strokeRect(p.x + 0.5, p.y + 0.5, 16, 28);
  ctx.strokeStyle = 'rgba(255,0,120,0.9)';
  ctx.strokeRect(p.x + 2.5, p.y + 4.5, 12, 24);
  for (const r of state.robots) {
    ctx.strokeStyle = 'rgba(255,60,60,0.9)';
    ctx.strokeRect(r.x + 0.5, r.y + 0.5, 22, 24);
    ctx.strokeStyle = 'rgba(255,60,60,0.35)';
    ctx.beginPath(); ctx.moveTo(r.minX, r.y + 26); ctx.lineTo(r.maxX + 22, r.y + 26); ctx.stroke();
  }
  for (const c of state.coins) {
    if (c.collected || c.banked) continue;
    ctx.strokeStyle = 'rgba(0,200,0,0.8)';
    ctx.strokeRect(c.x - 10, c.y - 10, 20, 20);
  }
  if (state.fire) for (const f of state.fires) {
    const ph = state.fire[f.group];
    ctx.strokeStyle = ph && ph.phase === 'on' ? 'rgba(255,0,0,0.9)' : 'rgba(255,160,0,0.5)';
    ctx.strokeRect(f.tx * TILE + 6, f.ty * TILE + 10, 20, 22);
  }
  ctx.restore();
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(0, 600, 520, 40);
  ctx.fillStyle = '#9f9';
  ctx.font = '11px ui-monospace,Consolas,monospace';
  const w = state.wind ? `${state.wind.phase}` : '-';
  const fA = state.fire && state.fire.A ? state.fire.A.phase : '-';
  const fB = state.fire && state.fire.B ? state.fire.B.phase : '-';
  ctx.fillText(`fps ${fps.toFixed(0)}  frame ${state.frame}  phase ${state.phase}  anim ${p.anim}  tile ${Math.floor((p.x + 8) / TILE)},${Math.floor((p.y + 27) / TILE)}`, 8, 616);
  ctx.fillText(`v ${p.vx.toFixed(0)},${p.vy.toFixed(0)}  wind ${w}  fireA ${fA}  fireB ${fB}  lives ${state.lives}  ${extra}`, 8, 632);
}

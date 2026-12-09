// Procedural sprites: Nib, Erasers, pigment drops, fire, folds, survey flags (plan §6.4).
import { PAL, tri, rgba, REGION_KEYS, font } from './palette.js';
import { hash, starPath, clamp, lerp, easeIn, easeOut } from './ink.js';

const TAU = Math.PI * 2;

// ───────────────────────────── Nib ─────────────────────────────

/**
 * Draw Nib with feet-center at (x,y).
 * @param {CanvasRenderingContext2D} ctx
 * @param {Object} o
 * @param {number} o.x @param {number} o.y @param {1|-1} o.facing
 * @param {string} o.anim @param {number} o.animT @param {number} o.walkDist @param {number} o.climbDist
 * @param {number} o.vx @param {number} o.vy @param {number} o.time seconds
 * @param {string} o.scarf hex @param {number} o.boil seed (−1 = no boil)
 * @param {number} [o.alpha] @param {number} [o.wind] −1..1 world-space wind push on scarf
 * @param {number} [o.draw] 0..1 progressive "drawing in" (respawn)
 * @param {boolean} [o.braking]
 */
export function drawNib(ctx, o) {
  const anim = o.anim;
  if (anim === 'hidden') return;
  const P = poseFor(o);
  if (!P) return;
  const j = (i) => (o.boil >= 0 ? (hash(o.boil, i, 3) - 0.5) * 0.9 : 0);
  for (const k in P.pts) { const p = P.pts[k]; p[0] += j(p[0] * 7 + k.length); p[1] += j(p[1] * 5 + k.length * 3); }

  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.globalAlpha = (o.alpha ?? 1) * (P.alpha ?? 1);
  if (P.rot) ctx.rotate(P.rot);
  ctx.scale((P.mirror === false ? 1 : o.facing) * (P.sx ?? 1), P.sy ?? 1);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (P.dash) ctx.setLineDash([2.5, 2.5]);
  const d = o.draw ?? 1;
  const pts = P.pts;
  const seg = (a, b, w = 2, t = 1) => {
    if (t <= 0) return;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(lerp(a[0], b[0], t), lerp(a[1], b[1], t));
    ctx.lineWidth = w;
    ctx.stroke();
  };
  // progressive draw order: nib → head → body → arms → legs (respawn "draws" Nib)
  const st = (i) => clamp(d * 6 - i, 0, 1);

  // scarf (behind body)
  if (st(2) > 0 && o.scarf) drawScarf(ctx, pts.neck, o, P, st(2));

  ctx.strokeStyle = PAL.ink;
  // legs
  seg(pts.hip, pts.k1, 2, st(4) * 2); if (st(4) > 0.5) seg(pts.k1, pts.f1, 2, (st(4) - 0.5) * 2);
  seg(pts.hip, pts.k2, 2, st(5) * 2); if (st(5) > 0.5) seg(pts.k2, pts.f2, 2, (st(5) - 0.5) * 2);
  // body
  seg(pts.neck, pts.hip, 2.2, st(2));
  // arms
  seg(pts.sh, pts.e1, 1.8, st(3) * 2); if (st(3) > 0.5) seg(pts.e1, pts.h1, 1.8, (st(3) - 0.5) * 2);
  seg(pts.sh, pts.e2, 1.8, st(3) * 2); if (st(3) > 0.5) seg(pts.e2, pts.h2, 1.8, (st(3) - 0.5) * 2);
  // head
  if (st(1) > 0) {
    const [hx, hy] = pts.head;
    ctx.beginPath();
    ctx.arc(hx, hy, 5.2, -Math.PI / 2, -Math.PI / 2 + TAU * st(1));
    ctx.fillStyle = PAL.paper.light;
    if (st(1) >= 1) ctx.fill();
    ctx.lineWidth = 2;
    ctx.stroke();
    if (st(1) >= 1 && !P.dash) {
      // eye: a single dot looking forward; blink now and then
      const blink = (Math.floor(o.time * 10) % 37) === 0;
      ctx.fillStyle = PAL.ink;
      if (blink) ctx.fillRect(hx + 1, hy - 0.4, 2.4, 0.9);
      else { ctx.beginPath(); ctx.arc(hx + 2, hy - 0.5, P.eyeR ?? 1.1, 0, TAU); ctx.fill(); }
    }
  }
  // nib tip on the head
  if (st(0) > 0) drawNibTip(ctx, pts.head[0], pts.head[1] - 5, P.tipRot || 0, st(0));
  ctx.restore();
}

function drawNibTip(ctx, x, y, rot, t) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.globalAlpha *= t;
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(-3, 0.5);
  ctx.quadraticCurveTo(-3.2, -4, 0, -8.5);
  ctx.quadraticCurveTo(3.2, -4, 3, 0.5);
  ctx.closePath();
  ctx.fillStyle = PAL.steel;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = PAL.ink;
  ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -7.5); ctx.lineTo(0, -2.5); ctx.lineWidth = 0.8; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -2.2, 0.9, 0, TAU); ctx.fillStyle = PAL.ink; ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillRect(-1.8, -4.5, 0.9, 3);
  ctx.restore();
}

function drawScarf(ctx, neck, o, P, t) {
  // scarf trails behind in local space; wind pushes it in world space
  const speed = Math.min(1, Math.abs(o.vx) / 300);
  const windLocal = (o.wind || 0) * (P.mirror === false ? 1 : o.facing);
  let dir = -1 - speed * 0.3 + windLocal * 1.6; // local x direction of trailing
  if (o.anim === 'climb') dir = 0.3 + windLocal;
  const len = (6 + speed * 8 + Math.abs(o.wind || 0) * 6) * t;
  const wave = Math.sin(o.time * (8 + speed * 10)) * (1.2 + speed * 1.5 + Math.abs(o.wind || 0) * 1.5);
  const sx = neck[0], sy = neck[1] + 1;
  const ex = sx + Math.sign(dir || -1) * len * Math.min(1, Math.abs(dir) + 0.3);
  const ey = sy + 2.5 - speed * 2 - Math.abs(o.wind || 0) * 2 + (P.scarfDrop || 0);
  ctx.save();
  ctx.setLineDash([]);
  ctx.lineCap = 'round';
  ctx.strokeStyle = o.scarf;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(sx - 2, sy);
  ctx.lineTo(sx + 2, sy);
  ctx.moveTo(sx, sy);
  ctx.quadraticCurveTo((sx + ex) / 2, sy + wave, ex, ey);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(sx, sy + 0.5);
  ctx.quadraticCurveTo((sx + ex) / 2 - 1, sy + 2 - wave, ex - Math.sign(dir || -1) * 2, ey + 2.5);
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

/** Compute the skeleton pose. All points in local space, feet at (0,0), facing +x. */
function poseFor(o) {
  const a = o.anim;
  const t = o.time;
  let head = [0, -24], neck = [0, -18.5], hip = [0, -10], sh = [0, -16.5];
  let k1, f1, k2, f2, e1, h1, e2, h2;
  const P = { alpha: 1, sx: 1, sy: 1, rot: 0, mirror: true, dash: false, tipRot: 0 };

  if (a === 'walk') {
    const ph = (o.walkDist / 80) * TAU;
    const A = Math.sin(ph) * 0.62;
    const bob = -Math.abs(Math.cos(ph)) * 1.1 + 0.5;
    head = [0.8, -24 + bob]; neck = [0.6, -18.5 + bob]; hip = [0, -10 + bob]; sh = [0.5, -16.5 + bob];
    const leg = (ang, phase) => {
      const lift = Math.max(0, Math.sin(phase)) * 2.4;
      const foot = [Math.sin(ang) * 8.5, -lift];
      const knee = [Math.sin(ang) * 4.2 + 1.6, hip[1] + 5.2 - lift * 0.4];
      return [knee, foot];
    };
    [k1, f1] = leg(A, ph + Math.PI / 2);
    [k2, f2] = leg(-A, ph - Math.PI / 2);
    const arm = (ang) => {
      const e = [sh[0] + Math.sin(ang) * 3.5 - 0.8, sh[1] + 4];
      return [e, [sh[0] + Math.sin(ang) * 7.5, sh[1] + 7.2 - Math.abs(ang) * 1.2]];
    };
    [e1, h1] = arm(-A * 0.9);
    [e2, h2] = arm(A * 0.9);
    P.rot = 0.06; // slight forward lean
  } else if (a === 'slide') {
    // arms flung wide, leaning back against the slide
    const lean = o.braking ? -0.32 : -0.22;
    P.rot = lean;
    head = [-1, -24]; neck = [-0.5, -18.5]; hip = [0, -10]; sh = [-0.5, -16.5];
    k1 = [4, -5]; f1 = [7.5, 0]; k2 = [-3, -5.5]; f2 = [-4.5, 0];
    const fl = Math.sin(t * 16) * 1.2;
    e1 = [5, -19 + fl]; h1 = [10, -21 + fl]; e2 = [-5, -18 - fl]; h2 = [-10, -20 - fl];
    P.scarfDrop = -2;
  } else if (a === 'climb') {
    const ph = (o.climbDist / 48) * TAU;
    const s = Math.sin(ph);
    P.mirror = false;
    head = [0, -24]; neck = [0, -18.5]; hip = [0, -10]; sh = [0, -16.5];
    e1 = [-6, -20 + s * 2]; h1 = [-7, -27 + s * 4];
    e2 = [6, -20 - s * 2]; h2 = [7, -27 - s * 4];
    k1 = [-5, -6 - s * 2]; f1 = [-5, 0 - s * 3];
    k2 = [5, -6 + s * 2]; f2 = [5, 0 + s * 3];
    P.eyeR = 0; // seen from behind
  } else if (a === 'fall') {
    const fl = Math.sin(t * 22);
    P.sy = 1.05;
    head = [0, -24]; neck = [0, -18.5]; hip = [0, -10]; sh = [0, -16.5];
    e1 = [-4, -22]; h1 = [-6 - fl, -30]; e2 = [4, -22]; h2 = [6 + fl, -30];
    k1 = [-2.5, -5]; f1 = [-3 + fl * 1.5, 0]; k2 = [3, -5.5]; f2 = [4 - fl * 1.5, -1];
    P.eyeR = 1.5;
  } else {
    // idle (also the base for door/dying)
    const br = Math.sin(t * 2.4) * 0.7;
    head = [0, -24 + br]; neck = [0, -18.5 + br * 0.6]; hip = [0, -10]; sh = [0, -16.5 + br * 0.5];
    k1 = [-2.2, -5]; f1 = [-3, 0]; k2 = [2.2, -5]; f2 = [3, 0];
    e1 = [-3, -12.5 + br * 0.4]; h1 = [-4, -8.5]; e2 = [3, -12.5 + br * 0.4]; h2 = [4, -8.5];
  }

  if (a === 'doorIn' || a === 'doorOut') {
    const p = clamp(o.animT / 12, 0, 1);
    const q = a === 'doorIn' ? p : 1 - p; // 0 = full body, 1 = pressed into the fold
    P.sx = 1 - easeIn(q) * 0.85;
    P.alpha = 1 - q * 0.55;
    P.dash = q > 0.15;
  }

  const pts = { head, neck, hip, sh, k1, f1, k2, f2, e1, h1, e2, h2 };

  if (a === 'dying') {
    // rewind into a line that coils back into the nib, then the nib splats (handled by particles)
    const T = o.animT;
    if (T < 6) { P.alpha = T % 2 ? 0.5 : 1; }
    else {
      const e = easeIn((T - 6) / 20);
      if (e >= 1) return null;
      const tip = [0, -30];
      for (const k in pts) { const p = pts[k]; p[0] = lerp(p[0], tip[0], e); p[1] = lerp(p[1], tip[1], e); }
      P.tipRot = e * 2.5;
      P.alpha = 1 - e * 0.3;
    }
    P.mirror = true;
  }
  P.pts = {};
  for (const k in pts) P.pts[k] = [pts[k][0], pts[k][1]];
  return P;
}

// ──────────────────────────── Eraser ────────────────────────────

/**
 * @param {number} cx center-bottom x @param {number} by bottom y
 * @param {{dir:number, state:string, t:number, id:string}} r
 */
export function drawEraser(ctx, cx, by, r, frame, alpha = 1) {
  const warn = r.state === 'warn';
  const wt = warn ? clamp(r.t / 18, 0, 1) : 0;
  const step = warn ? 0 : Math.sin(frame * 0.35 + (r.id ? r.id.length : 0));
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, by);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // legs (two little ink lines)
  ctx.strokeStyle = PAL.ink;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-4, -4); ctx.lineTo(-4 + step * 2.5, 0);
  ctx.moveTo(4, -4); ctx.lineTo(4 - step * 2.5, 0);
  ctx.stroke();
  // lean back & squash during the warn wind-up
  const lean = warn ? -r.dir * 0.14 * easeOut(wt * 1.6) : 0;
  ctx.rotate(lean);
  ctx.scale(r.dir * (1 + 0.05 * (warn ? 1 : 0)), 1 - (warn ? 0.1 * easeOut(wt * 1.6) : 0) + (warn ? 0 : Math.abs(step) * 0.02));
  // body
  const bx = -10, bw = 20, top = -23, bot = -3;
  ctx.beginPath();
  roundRect(ctx, bx, top, bw, bot - top, 4);
  ctx.fillStyle = PAL.eraser.main;
  ctx.fill();
  // worn top highlight
  ctx.fillStyle = PAL.eraser.light;
  ctx.beginPath(); roundRect(ctx, bx + 2, top + 1.5, bw - 7, 3, 1.5); ctx.fill();
  // sleeve
  ctx.fillStyle = PAL.sleeve;
  ctx.beginPath(); ctx.rect(bx - 0.5, -13, bw + 1, 9); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 0.6;
  ctx.beginPath(); ctx.moveTo(bx + 1, -11.5); ctx.lineTo(bx + bw - 1, -11.5); ctx.moveTo(bx + 1, -5.5); ctx.lineTo(bx + bw - 1, -5.5); ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = font('ui', 4.2, 'bold');
  ctx.textAlign = 'center';
  ctx.fillText('ERASE', 0, -7.2);
  // outline
  ctx.beginPath(); roundRect(ctx, bx, top, bw, bot - top, 4);
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.6; ctx.stroke();
  // eyes
  ctx.fillStyle = PAL.ink;
  ctx.strokeStyle = PAL.ink;
  if (warn && Math.floor(r.t / 3) % 2 === 0) {
    ctx.lineWidth = 1.2;
    for (const ex of [2, 7]) {
      ctx.beginPath();
      ctx.moveTo(ex - 1.5, -19.5); ctx.lineTo(ex + 0.5, -18); ctx.lineTo(ex - 1.5, -16.5);
      ctx.stroke();
    }
  } else {
    for (const ex of [2, 7]) { ctx.beginPath(); ctx.arc(ex, -18, 1.3, 0, TAU); ctx.fill(); }
  }
  // crumbs
  ctx.fillStyle = PAL.eraser.dark;
  ctx.fillRect(-11, -2, 1.5, 1.2); ctx.fillRect(-13, -1, 1, 1);
  ctx.restore();

  if (warn) {
    // the "!" pops over the head
    const pop = easeOut(clamp(r.t / 5, 0, 1));
    const s = pop * (1 + 0.25 * Math.sin(clamp(r.t / 5, 0, 1) * Math.PI));
    ctx.save();
    ctx.translate(cx, by - 32);
    ctx.scale(s, s);
    ctx.fillStyle = PAL.ink;
    ctx.beginPath();
    ctx.moveTo(-2.2, -11); ctx.quadraticCurveTo(0, -12.5, 2.2, -11); ctx.lineTo(0.9, -2.5); ctx.lineTo(-0.9, -2.5); ctx.closePath();
    ctx.fill();
    ctx.beginPath(); ctx.arc(0, 1.5, 1.7, 0, TAU); ctx.fill();
    if (r.t > 3) { ctx.beginPath(); ctx.arc(5, -9, 1.1, 0, TAU); ctx.arc(-4.5, -12, 0.7, 0, TAU); ctx.fill(); }
    ctx.restore();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
export { roundRect };

// ──────────────────────────── Pigment ────────────────────────────

export function coinPath(ctx, x, y, s = 1) {
  ctx.moveTo(x, y - 9 * s);
  ctx.bezierCurveTo(x + 2 * s, y - 5 * s, x + 7 * s, y - 1 * s, x + 7 * s, y + 3 * s);
  ctx.arc(x, y + 3 * s, 7 * s, 0, Math.PI);
  ctx.bezierCurveTo(x - 7 * s, y - 1 * s, x - 2 * s, y - 5 * s, x, y - 9 * s);
  ctx.closePath();
}

/** Pigment drop. `banked` → dashed hollow shell. */
export function drawCoin(ctx, x, y, key, time, phase, banked, scale = 1) {
  const bob = Math.sin((time / 1.6) * TAU + phase) * 2;
  const t = tri(key);
  ctx.save();
  if (banked) {
    ctx.setLineDash([2, 2.5]);
    ctx.globalAlpha = 0.5;
    ctx.beginPath(); coinPath(ctx, x, y + bob, scale);
    ctx.strokeStyle = PAL.ink2; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.restore();
    return;
  }
  // soft colored glow
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = t.light;
  ctx.beginPath(); ctx.arc(x, y + bob + 2, 12 * scale, 0, TAU); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.beginPath(); coinPath(ctx, x, y + bob, scale);
  ctx.fillStyle = t.main; ctx.fill();
  ctx.lineWidth = 1.6; ctx.strokeStyle = PAL.ink; ctx.stroke();
  // inner darker pool
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = t.dark;
  ctx.beginPath(); ctx.arc(x + 1.5 * scale, y + bob + 5 * scale, 3.5 * scale, 0, TAU); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath(); ctx.ellipse(x - 2.6 * scale, y + bob + 0.5 * scale, 1.4 * scale, 2.6 * scale, 0.4, 0, TAU); ctx.fill();
  ctx.restore();
}

// ───────────────────────────── Fire ─────────────────────────────

function tongue(ctx, cx, base, w, h, sway) {
  ctx.moveTo(cx - w / 2, base);
  ctx.bezierCurveTo(cx - w / 2, base - h * 0.45, cx - w * 0.15 + sway * 0.5, base - h * 0.7, cx + sway, base - h);
  ctx.bezierCurveTo(cx + w * 0.2 + sway * 0.5, base - h * 0.65, cx + w / 2, base - h * 0.45, cx + w / 2, base);
  ctx.closePath();
}

/**
 * @param {number} x tile left @param {number} y tile top
 * @param {{phase:string,t:number,progress:number}|null} ph
 */
export function drawFire(ctx, x, y, ph, frame, seed = 0) {
  const base = y + 31;
  const cx = x + 16;
  const phase = ph ? ph.phase : 'off';
  const prog = ph ? ph.progress : 0;
  ctx.save();
  ctx.lineJoin = 'round';
  // ash pile
  ctx.fillStyle = phase === 'warn' ? mixHeat(prog) : '#6A6570';
  ctx.beginPath();
  ctx.moveTo(x + 5, base); ctx.quadraticCurveTo(x + 9, base - 6, x + 14, base - 4);
  ctx.quadraticCurveTo(x + 18, base - 8, x + 22, base - 4); ctx.quadraticCurveTo(x + 26, base - 5, x + 27, base);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.2; ctx.stroke();
  // little charcoal sticks
  ctx.beginPath(); ctx.moveTo(x + 8, base - 1); ctx.lineTo(x + 20, base - 6); ctx.moveTo(x + 24, base - 1); ctx.lineTo(x + 12, base - 5);
  ctx.lineWidth = 1.4; ctx.stroke();

  if (phase === 'off' || phase === 'warn') {
    // smoke wisp
    ctx.globalAlpha = phase === 'off' ? 0.35 : 0.2;
    ctx.strokeStyle = PAL.ink2;
    ctx.lineWidth = 1;
    ctx.beginPath();
    const w = frame * 0.05 + seed;
    ctx.moveTo(cx, base - 6);
    ctx.bezierCurveTo(cx + Math.sin(w) * 4, base - 12, cx - Math.sin(w * 1.3) * 4, base - 18, cx + Math.sin(w * 0.7) * 3, base - 24);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  if (phase === 'warn') {
    // warm heat halo growing; flicker speeds up with progress
    const flick = 0.75 + 0.25 * Math.sin(frame * (0.4 + prog * 1.4));
    const a = (0.15 + prog * 0.4) * flick;
    const gr = ctx.createRadialGradient(cx, base - 4, 1, cx, base - 6, 26);
    gr.addColorStop(0, `rgba(240,138,60,${a})`);
    gr.addColorStop(1, 'rgba(240,138,60,0)');
    ctx.fillStyle = gr;
    ctx.fillRect(x - 12, y - 12, 56, 48);
    // lower edge glow on the tile
    ctx.fillStyle = `rgba(255,213,107,${a * 0.9})`;
    ctx.fillRect(x + 4, base - 1, 24, 2);
    // a tiny pilot flame near the end
    if (prog > 0.55) {
      const h = (prog - 0.55) * 18;
      ctx.beginPath(); tongue(ctx, cx, base - 3, 6, h, Math.sin(frame * 0.6) * 1.5);
      ctx.fillStyle = PAL.flameMid; ctx.fill();
    }
  } else if (phase === 'on') {
    const ending = ph && ph.t !== undefined ? clamp((prog - 0.88) / 0.12, 0, 1) : 0;
    const start = clamp(prog * 8, 0, 1);
    const hk = easeOut(start) * (1 - ending * 0.5);
    // glow
    const gr = ctx.createRadialGradient(cx, base - 10, 2, cx, base - 10, 34);
    gr.addColorStop(0, 'rgba(255,190,90,0.45)');
    gr.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = gr;
    ctx.fillRect(x - 18, y - 30, 68, 68);
    const tongues = [[-6, 0.8, 1.3], [5, 0.9, 2.1], [0, 1, 0.4]];
    for (const [ox, sc, ph2] of tongues) {
      const sway = Math.sin(frame * 0.22 + ph2 + seed) * 3;
      const fl = 1 + Math.sin(frame * 0.5 + ph2 * 3) * 0.08;
      const H = 30 * sc * hk * fl;
      ctx.beginPath(); tongue(ctx, cx + ox, base, 16 * sc, H, sway);
      ctx.fillStyle = PAL.flameOuter; ctx.fill();
      ctx.lineWidth = 1.3; ctx.strokeStyle = PAL.ink; ctx.stroke();
      ctx.beginPath(); tongue(ctx, cx + ox, base, 10 * sc, H * 0.68, sway * 0.8);
      ctx.fillStyle = PAL.flameMid; ctx.fill();
      ctx.beginPath(); tongue(ctx, cx + ox, base, 5 * sc, H * 0.38, sway * 0.6);
      ctx.fillStyle = PAL.flameCore; ctx.fill();
    }
    // heat shimmer lines above the tile
    ctx.strokeStyle = 'rgba(43,42,51,0.18)';
    ctx.lineWidth = 0.8;
    for (let i = 0; i < 3; i++) {
      const yy = y - 6 - i * 8;
      const off = Math.sin(frame * 0.3 + i * 2 + seed) * 3;
      ctx.beginPath();
      ctx.moveTo(x + 6 + off, yy);
      ctx.quadraticCurveTo(x + 16 + off, yy - 3, x + 26 + off, yy);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function mixHeat(p) {
  const r = Math.round(106 + (210 - 106) * p), g = Math.round(101 + (80 - 101) * p), b = Math.round(112 + (50 - 112) * p);
  return `rgb(${r},${g},${b})`;
}

// ───────────────────────────── Fold ─────────────────────────────

/**
 * Crease door in tile (x,y): a paper fold that parts into a dark, softly lit opening —
 * an inviting gap in the page (research #14), not a spike.
 * `open` 0..1 as Nib approaches (within 2 tiles); `occupied` → Nib peeking from inside;
 * `shiver` 0..1 while an Eraser brushes past.
 */
export function drawDoor(ctx, x, y, open, occupied, time, shiver = 0) {
  const cx = x + 16 + (shiver ? Math.sin(time * 70) * 1.5 * shiver : 0);
  const bot = y + 32;
  const top = y - 6;
  const o = occupied ? 1 : open;
  const half = 4.5 + o * 4.5;           // opening half-width: 9px closed → 18px open
  const flap = 4 + o * 5;               // folded-back paper flaps
  const archY = top + half;             // rounded top, never pointed
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // soft inviting glow on the paper around the fold
  const glowA = 0.1 + o * 0.22 + (occupied ? 0.06 * Math.sin(time * Math.PI * 2) : 0);
  const glow = ctx.createRadialGradient(cx, bot - 10, 2, cx, bot - 14, 30);
  glow.addColorStop(0, `rgba(255,214,140,${glowA})`);
  glow.addColorStop(1, 'rgba(255,214,140,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - 32, top - 8, 64, bot - top + 8);

  const opening = () => {
    ctx.beginPath();
    ctx.moveTo(cx - half, bot);
    ctx.lineTo(cx - half, archY);
    ctx.arc(cx, archY, half, Math.PI, 0);
    ctx.lineTo(cx + half, bot);
    ctx.closePath();
  };

  // interior: the dark desk beneath the page, warm light pooling at the bottom
  opening();
  const inner = ctx.createLinearGradient(0, top, 0, bot);
  inner.addColorStop(0, PAL.deskEdge);
  inner.addColorStop(1, PAL.desk);
  ctx.fillStyle = inner;
  ctx.fill();
  ctx.save();
  opening(); ctx.clip();
  const pool = ctx.createRadialGradient(cx, bot, 1, cx, bot, 20);
  pool.addColorStop(0, `rgba(255,200,120,${0.18 + o * 0.25})`);
  pool.addColorStop(1, 'rgba(255,200,120,0)');
  ctx.fillStyle = pool;
  ctx.fillRect(cx - half, top, half * 2, bot - top);
  if (occupied) {
    // Nib peeking out: two ink-bright eyes that blink
    const blink = Math.floor(time * 2.2) % 7 === 0;
    ctx.fillStyle = '#F4ECDA';
    if (blink) { ctx.fillRect(cx - 4.5, y + 13, 3, 1); ctx.fillRect(cx + 1.5, y + 13, 3, 1); }
    else { ctx.beginPath(); ctx.arc(cx - 3, y + 13, 1.4, 0, TAU); ctx.arc(cx + 3, y + 13, 1.4, 0, TAU); ctx.fill(); }
    // and the steel nib tip glinting above them
    ctx.fillStyle = PAL.steel;
    ctx.beginPath(); ctx.moveTo(cx - 2, y + 7); ctx.lineTo(cx, y + 2); ctx.lineTo(cx + 2, y + 7); ctx.closePath(); ctx.fill();
  }
  ctx.restore();

  // folded-back flaps: lit on the left, shaded on the right
  ctx.fillStyle = PAL.paper.light;
  ctx.beginPath();
  ctx.moveTo(cx - half, bot); ctx.lineTo(cx - half, archY);
  ctx.quadraticCurveTo(cx - half - flap * 0.6, archY - 4, cx - half - flap, archY + 4);
  ctx.lineTo(cx - half - flap, bot); ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = PAL.paper.dark;
  ctx.beginPath();
  ctx.moveTo(cx + half, bot); ctx.lineTo(cx + half, archY);
  ctx.quadraticCurveTo(cx + half + flap * 0.6, archY - 4, cx + half + flap, archY + 4);
  ctx.lineTo(cx + half + flap, bot); ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // shadow cast by the right flap onto the page
  const sh = ctx.createLinearGradient(cx + half + flap, 0, cx + half + flap + 6, 0);
  sh.addColorStop(0, 'rgba(43,42,51,0.22)');
  sh.addColorStop(1, 'rgba(43,42,51,0)');
  ctx.fillStyle = sh;
  ctx.fillRect(cx + half + flap, archY + 4, 6, bot - archY - 4);

  // dashed cut line around the opening + the fold line continuing up the page
  opening();
  ctx.setLineDash([3, 2.5]);
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.3; ctx.stroke();
  ctx.globalAlpha = 0.35;
  ctx.beginPath(); ctx.moveTo(cx, top - 2); ctx.lineTo(cx, top - 14); ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  // threshold line on the ground
  ctx.beginPath(); ctx.moveTo(cx - half - flap - 2, bot); ctx.lineTo(cx + half + flap + 2, bot);
  ctx.lineWidth = 1.6; ctx.stroke();
  ctx.restore();
}

// ───────────────────────────── Flag ─────────────────────────────

/** Survey marker: pole from bottomY up to topY, pennant in level color (or four stripes). */
export function drawFlag(ctx, x, topY, bottomY, key, time, burst = 0) {
  ctx.save();
  ctx.lineCap = 'round';
  // peg + mound
  ctx.fillStyle = PAL.paper.dark;
  ctx.beginPath(); ctx.ellipse(x, bottomY, 8, 2.5, 0, 0, TAU); ctx.fill();
  // pole (double ink line, wood between)
  ctx.fillStyle = '#C9A877';
  ctx.fillRect(x - 1.6, topY, 3.2, bottomY - topY);
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(x - 1.6, topY); ctx.lineTo(x - 1.6, bottomY); ctx.moveTo(x + 1.6, topY); ctx.lineTo(x + 1.6, bottomY); ctx.stroke();
  // survey bands
  for (let yy = topY + 18; yy < bottomY - 4; yy += 12) {
    ctx.fillStyle = PAL.ember.main; ctx.fillRect(x - 1.6, yy, 3.2, 5);
  }
  // cross-hair
  ctx.beginPath(); ctx.arc(x, topY - 4, 3.5, 0, TAU); ctx.moveTo(x - 6, topY - 4); ctx.lineTo(x + 6, topY - 4);
  ctx.moveTo(x, topY - 10); ctx.lineTo(x, topY + 2); ctx.lineWidth = 1; ctx.stroke();
  // pennant
  const fy = topY + 2, fw = 26, fh = 16;
  const wv = (k) => Math.sin(time * 4 + k) * 2.4;
  ctx.beginPath();
  ctx.moveTo(x + 1.6, fy);
  ctx.quadraticCurveTo(x + fw * 0.5, fy + wv(0), x + fw, fy + fh / 2 + wv(1));
  ctx.quadraticCurveTo(x + fw * 0.5, fy + fh + wv(2), x + 1.6, fy + fh);
  ctx.closePath();
  if (key === 'all') {
    ctx.save(); ctx.clip();
    for (let i = 0; i < 4; i++) { ctx.fillStyle = PAL[REGION_KEYS[i]].main; ctx.fillRect(x + 1.6 + i * (fw / 4), fy - 4, fw / 4 + 0.5, fh + 8); }
    ctx.restore();
  } else {
    ctx.fillStyle = tri(key).main; ctx.fill();
  }
  ctx.lineWidth = 1.4; ctx.strokeStyle = PAL.ink; ctx.stroke();
  if (burst > 0) {
    ctx.globalAlpha = (1 - burst) * 0.8;
    ctx.fillStyle = key === 'all' ? PAL.wheat.main : tri(key).main;
    ctx.beginPath(); ctx.arc(x + fw / 2, fy + fh / 2, 10 + burst * 40, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

// ─────────────────────────── Decorations ───────────────────────────

/** Paper pennant stuck in the ground; `lean` radians (wind telegraph). */
export function drawPennant(ctx, x, y, lean, color, time, seed) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(lean + Math.sin(time * 3 + seed) * 0.05);
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 1.1; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -13); ctx.stroke();
  const fl = Math.sin(time * (6 + Math.abs(lean) * 20) + seed) * (1 + Math.abs(lean) * 3);
  ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(8, -10.5 + fl * 0.4); ctx.lineTo(0, -8); ctx.closePath();
  ctx.fillStyle = color; ctx.fill(); ctx.lineWidth = 0.9; ctx.stroke();
  ctx.restore();
}

export function drawWheat(ctx, x, y, lean, time, seed) {
  ctx.save();
  ctx.translate(x, y);
  const sway = lean + Math.sin(time * 2.5 + seed) * 0.06;
  ctx.strokeStyle = rgba(PAL.wheat.dark, 0.9); ctx.lineWidth = 1; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, 0);
  const tx = Math.sin(sway) * 12, ty = -Math.cos(sway) * 12;
  ctx.quadraticCurveTo(tx * 0.3, -6, tx, ty); ctx.stroke();
  ctx.fillStyle = PAL.wheat.main;
  for (let i = 0; i < 3; i++) {
    const px = tx - Math.sin(sway) * i * 2.2, py = ty + Math.cos(sway) * i * 2.2;
    ctx.beginPath(); ctx.ellipse(px - 1.2, py, 1, 1.8, sway - 0.5, 0, TAU); ctx.ellipse(px + 1.2, py, 1, 1.8, sway + 0.5, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

export function drawSprout(ctx, x, y, time, seed) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(time * 1.5 + seed) * 0.08);
  ctx.strokeStyle = PAL.moss.dark; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -6); ctx.stroke();
  ctx.fillStyle = PAL.moss.main;
  ctx.beginPath(); ctx.ellipse(-2.5, -6.5, 2.6, 1.3, -0.5, 0, TAU); ctx.ellipse(2.5, -7.5, 2.6, 1.3, 0.5, 0, TAU); ctx.fill();
  ctx.restore();
}

/** Small ink droplet icon (lives). */
export function drawInkDrop(ctx, x, y, s = 1, color = PAL.ink) {
  ctx.save();
  ctx.beginPath(); coinPath(ctx, x, y, s);
  ctx.fillStyle = color; ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath(); ctx.ellipse(x - 2.4 * s, y + 0.5 * s, 1.1 * s, 2.2 * s, 0.4, 0, TAU); ctx.fill();
  ctx.restore();
}

export { starPath };

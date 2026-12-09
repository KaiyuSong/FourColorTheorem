// Event → sound (plan §8). All warnings fire at ctx.currentTime with zero scheduling
// delay so the sound leads the visual telegraph by 2–3 frames (research #5).
import { mtof } from './synth.js';

/**
 * @param {ReturnType<import('./synth.js').createSynth>} S
 * @param {AudioNode} out sfx bus
 * @param {ReturnType<import('./music.js').createMusic>} M
 */
export function createSfx(S, out, M) {
  const ac = S.ac;
  const now = () => ac.currentTime;
  const k = (deg, oct = 0) => mtof(M.note(deg, oct));
  const I = S.inst;

  const play = {
    footstep(e) {
      if (e.surface === 'ice') {
        S.tone(out, now(), { type: 'sine', f0: 2600 + Math.random() * 300, dur: 0.04, vel: 0.05 });
        S.noise(out, now(), { dur: 0.03, vel: 0.05, type: 'highpass', f0: 6000 });
      } else S.noise(out, now(), { dur: 0.045, vel: 0.11, type: 'bandpass', f0: 2200 + Math.random() * 600, q: 1.2 });
    },
    land(e) {
      const v = Math.min(1, (e.speed || 240) / 540);
      S.noise(out, now(), { dur: 0.12, vel: 0.12 + v * 0.2, type: 'lowpass', f0: 500 + v * 300, q: 0.8 });
      S.tone(out, now(), { type: 'sine', f0: 140, f1: 70, dur: 0.1, vel: 0.1 + v * 0.15 });
    },
    climbStart() { play.tick(1); },
    climbStep() { play.tick(0.5); },
    tick(v) { S.tone(out, now(), { type: 'square', f0: 1200, dur: 0.025, vel: 0.07 * v, filter: { type: 'bandpass', f: 1200 }, q: 6 }); },
    climbEnd() {},
    doorEnter() {
      S.noise(out, now(), { dur: 0.16, vel: 0.22, type: 'bandpass', f0: 3200, f1: 700, q: 2 });
      S.noise(out, now() + 0.09, { dur: 0.06, vel: 0.12, type: 'bandpass', f0: 1800, q: 3 });
    },
    doorExit() {
      S.noise(out, now(), { dur: 0.16, vel: 0.2, type: 'bandpass', f0: 700, f1: 3200, q: 2 });
    },
    coin() {
      const t = now();
      I.bell(out, t, M.note(4, 1), 0.2, 0.14);
      I.bell(out, t + 0.07, M.note(7, 1), 0.3, 0.16);
      S.tone(out, t + 0.07, { type: 'sine', f0: k(7, 2) * 2, dur: 0.12, vel: 0.04 });
    },
    allCoins() {
      const t = now() + 0.15;
      [0, 2, 4, 7].forEach((d, i) => I.bell(out, t + i * 0.08, M.note(d, 1), 0.3, 0.13));
    },
    extraLife() {
      const t = now() + 0.5;
      S.tone(out, t, { type: 'sine', f0: 300, f1: 700, dur: 0.12, vel: 0.2 });
    },
    checkpoint() {
      const t = now();
      S.tone(out, t, { type: 'sine', f0: 1800, dur: 0.4, vel: 0.12 });
      S.tone(out, t, { type: 'sine', f0: 2700, dur: 0.2, vel: 0.05 });
      S.noise(out, t + 0.02, { dur: 0.1, vel: 0.08, type: 'bandpass', f0: 2500, f1: 1200 });
    },
    robotTurnWarn() {
      S.tone(out, now(), { type: 'sawtooth', f0: k(4, -1), f1: k(4, -1) * 1.6, dur: 0.12, vel: 0.07, filter: { type: 'lowpass', f: 1800 } });
    },
    robotTurn() {},
    windWarn() {
      const t = now();
      S.noise(out, t, { dur: 0.6, vel: 0.16, type: 'bandpass', f0: 400, f1: 1200, q: 1.5, curve: 'swell' });
      I.flute(out, t, M.note(0, -1), 0.5, 0.08);
    },
    gust() {
      S.noise(out, now(), { dur: 0.6, vel: 0.22, type: 'lowpass', f0: 1500, f1: 700, q: 0.5, attack: 0.04 });
    },
    gustEnding() { play.softEnd(); },
    windCalm() {},
    fireEnding() { play.softEnd(); },
    softEnd() {
      const t = now();
      I.musicBox(out, t, M.note(4, 0), 0.1, 0.07);
      I.musicBox(out, t + 0.1, M.note(2, 0), 0.1, 0.07);
    },
    fireWarn() {
      const t = now();
      [0, 0.24, 0.4].forEach((d) => S.noise(out, t + d, { dur: 0.03, vel: 0.14, type: 'highpass', f0: 3000 }));
      S.tone(out, t, { type: 'sine', f0: 60, f1: 95, dur: 0.55, vel: 0.12, attack: 0.3 });
    },
    fireOn() {
      S.noise(out, now(), { dur: 0.4, vel: 0.26, type: 'lowpass', f0: 900, f1: 300, attack: 0.01 });
      S.tone(out, now(), { type: 'sine', f0: 90, f1: 45, dur: 0.3, vel: 0.2 });
    },
    fireOff() {
      S.noise(out, now(), { dur: 0.35, vel: 0.12, type: 'highpass', f0: 4000, f1: 2500 });
    },
    death() {
      const t = now();
      S.tone(out, t, { type: 'sine', f0: 800, f1: 120, dur: 0.4, vel: 0.25 });
      S.noise(out, t + 0.4, { dur: 0.18, vel: 0.2, type: 'bandpass', f0: 900, q: 0.8 });
      M.dip(0.5);
    },
    respawn() {
      const t = now();
      S.tone(out, t, { type: 'sine', f0: 900, f1: 600, dur: 0.06, vel: 0.15 });
      S.noise(out, t + 0.05, { dur: 0.25, vel: 0.07, type: 'bandpass', f0: 1200, f1: 4000, q: 1 });
    },
    fall() {
      const t = now();
      S.tone(out, t, { type: 'sine', f0: 600, f1: 150, dur: 0.5, vel: 0.18 });
      S.noise(out, t + 0.1, { dur: 0.25, vel: 0.16, type: 'bandpass', f0: 1500, f1: 5000, q: 1 });
      S.noise(out, t + 0.3, { dur: 0.2, vel: 0.12, type: 'bandpass', f0: 4000, f1: 1200, q: 1 });
    },
    levelComplete(e) {
      M.fadeOut(0.5);
      const t = now();
      const notes = [0, 2, 4, 7, 9, 11, 14];
      notes.forEach((d, i) => I.pluck(out, t + i * (e.quick ? 0.06 : 0.12), M.note(d, 0), 0.2, 0.18));
      I.bell(out, t + notes.length * (e.quick ? 0.06 : 0.12), M.note(14, 0), 1, 0.16);
    },
    gameOver() {
      const t = now();
      [67, 63, 60].forEach((m, i) => I.musicBox(out, t + i * 0.32, m, 0.4, 0.16)); // minor, descending
    },
    levelStart() {},
    respawned() {},
  };

  /** UI sounds */
  const ui = {
    move() { S.noise(out, now(), { dur: 0.05, vel: 0.07, type: 'bandpass', f0: 4200, q: 2 }); },
    confirm() {
      S.tone(out, now(), { type: 'sine', f0: 150, f1: 80, dur: 0.12, vel: 0.22 });
      S.noise(out, now(), { dur: 0.06, vel: 0.1, type: 'lowpass', f0: 1200 });
    },
    back() { S.noise(out, now(), { dur: 0.08, vel: 0.08, type: 'bandpass', f0: 2500, f1: 1200, q: 2 }); },
    stamp() {
      S.tone(out, now(), { type: 'sine', f0: 120, f1: 60, dur: 0.15, vel: 0.3 });
      S.noise(out, now(), { dur: 0.08, vel: 0.16, type: 'lowpass', f0: 1800 });
    },
    page() {
      S.noise(out, now(), { dur: 0.22, vel: 0.14, type: 'bandpass', f0: 1200, f1: 5000, q: 1 });
    },
    flood() { [0, 2, 4, 7].forEach((d, i) => I.bell(out, now() + i * 0.1, M.note(d, 1), 0.3, 0.1)); },
    dot() { S.tone(out, now(), { type: 'sine', f0: 1400, f1: 900, dur: 0.08, vel: 0.12 }); },
    gameOver() { play.gameOver(); },
  };

  return {
    event(e) { const f = play[e.type]; if (f) f(e); },
    ui(name) { const f = ui[name]; if (f) f(); },
  };
}

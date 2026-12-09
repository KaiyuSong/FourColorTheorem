// Web Audio voices: all instruments are synthesized (plan §8).

export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

/** @param {AudioContext} ac */
export function createSynth(ac) {
  // shared white-noise buffer (2s)
  const noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  {
    const d = noiseBuf.getChannelData(0);
    let s = 12345;
    for (let i = 0; i < d.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; d[i] = (s / 0x7fffffff) * 2 - 1; }
  }

  function env(g, t, peak, attack, dur, release = 0) {
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + dur + release);
  }

  function osc(type, freq, t, stop) {
    const o = ac.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.start(t);
    o.stop(stop + 0.05);
    return o;
  }

  /** Generic one-shot tone with optional pitch glide and filter. */
  function tone(dest, t, o) {
    const { type = 'sine', f0 = 440, f1 = 0, dur = 0.2, vel = 0.3, attack = 0.005, filter = null, q = 1, detune = 0 } = o;
    const g = ac.createGain();
    const s = osc(type, f0, t, t + attack + dur);
    if (detune) s.detune.setValueAtTime(detune, t);
    if (f1) s.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + attack + dur);
    let node = s;
    if (filter) {
      const f = ac.createBiquadFilter();
      f.type = filter.type || 'lowpass';
      f.frequency.setValueAtTime(filter.f || 1000, t);
      if (filter.f1) f.frequency.exponentialRampToValueAtTime(filter.f1, t + attack + dur);
      f.Q.value = q;
      node.connect(f); node = f;
    }
    node.connect(g);
    g.connect(dest);
    env(g, t, vel, attack, dur);
    return g;
  }

  /** Filtered noise burst with optional sweep. */
  function noise(dest, t, o) {
    const { dur = 0.1, vel = 0.2, type = 'bandpass', f0 = 1000, f1 = 0, q = 1, attack = 0.003, curve = 'exp' } = o;
    const src = ac.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const f = ac.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(f0, t);
    if (f1) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + attack + dur);
    f.Q.value = q;
    const g = ac.createGain();
    src.connect(f); f.connect(g); g.connect(dest);
    if (curve === 'swell') {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vel, t + dur * 0.85);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    } else env(g, t, vel, attack, dur);
    src.start(t, Math.random() * 1.5);
    src.stop(t + attack + dur + 0.05);
    return g;
  }

  // ── instruments: (dest, t, midi, dur, vel) ──
  const inst = {
    musicBox(dest, t, m, dur, vel = 0.25) {
      const f = mtof(m);
      tone(dest, t, { type: 'sine', f0: f, dur: Math.max(0.6, dur * 1.5), vel, attack: 0.002 });
      tone(dest, t, { type: 'sine', f0: f * 3, dur: 0.25, vel: vel * 0.25, attack: 0.002 });
      tone(dest, t, { type: 'sine', f0: f * 2, dur: 0.4, vel: vel * 0.2, attack: 0.002 });
    },
    pluck(dest, t, m, dur, vel = 0.3) {
      const f = mtof(m);
      tone(dest, t, { type: 'triangle', f0: f, dur: Math.min(0.5, 0.18 + dur * 0.4), vel, attack: 0.003, filter: { type: 'lowpass', f: f * 6, f1: f * 1.5 } });
      tone(dest, t, { type: 'sine', f0: f * 2, dur: 0.08, vel: vel * 0.25, attack: 0.002 });
    },
    bell(dest, t, m, dur, vel = 0.22) {
      const f = mtof(m);
      tone(dest, t, { type: 'sine', f0: f, dur: 1.4, vel, attack: 0.002 });
      tone(dest, t, { type: 'sine', f0: f * 2.76, dur: 0.6, vel: vel * 0.35, attack: 0.002 });
      tone(dest, t, { type: 'sine', f0: f * 5.4, dur: 0.25, vel: vel * 0.15, attack: 0.002 });
    },
    flute(dest, t, m, dur, vel = 0.2) {
      const f = mtof(m);
      const g = ac.createGain();
      g.connect(dest);
      const d = Math.max(0.2, dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vel, t + 0.06);
      g.gain.setValueAtTime(vel * 0.85, t + d * 0.8);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.15);
      const o = osc('sine', f, t, t + d + 0.2);
      const lfo = osc('sine', 5.2, t, t + d + 0.2);
      const lg = ac.createGain(); lg.gain.value = f * 0.006;
      lfo.connect(lg); lg.connect(o.frequency);
      o.connect(g);
      noise(dest, t, { dur: d * 0.9, vel: vel * 0.25, type: 'bandpass', f0: f * 2, q: 4, attack: 0.04 });
    },
    marimba(dest, t, m, dur, vel = 0.28) {
      const f = mtof(m);
      tone(dest, t, { type: 'square', f0: f, dur: 0.22, vel: vel * 0.5, attack: 0.002, filter: { type: 'lowpass', f: f * 3, f1: f }, q: 2 });
      tone(dest, t, { type: 'sine', f0: f, dur: 0.35, vel, attack: 0.002 });
      tone(dest, t, { type: 'sine', f0: f * 4, dur: 0.05, vel: vel * 0.3, attack: 0.001 });
    },
    pad(dest, t, m, dur, vel = 0.06) {
      const f = mtof(m);
      const g = ac.createGain();
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 0.5;
      lp.connect(g); g.connect(dest);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vel, t + Math.min(0.6, dur * 0.4));
      g.gain.setValueAtTime(vel, t + dur * 0.7);
      g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.4);
      for (const det of [-7, 7]) {
        const o = osc('sawtooth', f, t, t + dur + 0.45);
        o.detune.value = det;
        o.connect(lp);
      }
    },
    bass(dest, t, m, dur, vel = 0.3) {
      tone(dest, t, { type: 'sine', f0: mtof(m), dur: Math.max(0.15, dur * 0.9), vel, attack: 0.01 });
      tone(dest, t, { type: 'triangle', f0: mtof(m), dur: 0.08, vel: vel * 0.3, attack: 0.003 });
    },
    wood(dest, t, _m, _d, vel = 0.18) { noise(dest, t, { dur: 0.04, vel, type: 'bandpass', f0: 1100, q: 8 }); },
    kick(dest, t, _m, _d, vel = 0.45) { tone(dest, t, { type: 'sine', f0: 120, f1: 50, dur: 0.22, vel, attack: 0.002 }); },
    hat(dest, t, _m, _d, vel = 0.05) { noise(dest, t, { dur: 0.03, vel, type: 'highpass', f0: 7000, q: 0.7 }); },
    shaker(dest, t, _m, _d, vel = 0.05) { noise(dest, t, { dur: 0.06, vel, type: 'bandpass', f0: 5000, q: 1.5 }); },
  };

  /** Procedural small-room impulse response (1.6s exponential decay). */
  function makeImpulse(seconds = 1.6) {
    const len = Math.floor(ac.sampleRate * seconds);
    const buf = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    return buf;
  }

  return { ac, tone, noise, inst, makeImpulse, mtof };
}

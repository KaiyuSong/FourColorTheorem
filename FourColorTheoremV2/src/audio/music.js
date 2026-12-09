// Step sequencer + per-scene songs (plan §8). Scheduling uses AudioContext time
// with a 100ms lookahead polled every 25ms, so it never depends on frame rate.

const MODES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
};

/** "0 . 2 4 - ." → 8 eighth-note tokens per bar. */
const bar = (s) => s.trim().split(/\s+/);

export const SONGS = {
  title: {
    bpm: 72, root: 72, mode: 'major', lead: 'musicBox', pad: true, bassStyle: 'soft', perc: null,
    chords: [0, 5, 3, 4, 0, 5, 1, 4],
    mel: ['4 . 2 . 4 7 - .', '5 . 4 . 2 . - .', '3 . 5 . 7 . 5 .', '4 - - . 1 . 2 .', '4 . 2 . 4 7 - 8', '9 . 7 . 5 . - .', '8 . 7 . 5 . 4 .', '2 - - - 0 - - .'].map(bar),
  },
  level0: { // Mossland — G major pentatonic, warm and bouncy
    bpm: 96, root: 67, mode: 'major', lead: 'pluck', pad: true, bassStyle: 'walk', perc: 'wood',
    chords: [0, 3, 4, 0, 5, 3, 1, 4],
    mel: ['0 . 2 4 . 2 4 .', '5 . 4 . 2 . - .', '3 . 5 . 7 . 5 4', '4 - - . . . . .', '0 . 2 4 . 2 4 7', '7 . 5 . 4 . 2 .', '1 . 2 . 4 . 5 .', '4 - 2 - 0 - - .'].map(bar),
  },
  level1: { // Frostmere — D lydian, glassy with a long echo
    bpm: 84, root: 74, mode: 'lydian', lead: 'bell', pad: true, padHigh: true, bassStyle: 'soft', perc: 'shaker', delay: 0.35,
    chords: [0, 1, 0, 1, 5, 4, 1, 0],
    mel: ['4 . . 3 . . 7 .', '6 - - . . . . .', '4 . . 3 . . 2 .', '1 - - . . . . .', '7 . . 8 . . 9 .', '8 - - . 6 . . .', '4 . 3 . 2 . 1 .', '0 - - - . . . .'].map(bar),
  },
  level2: { // Windfield — A dorian, breathy flute over a plucked ostinato
    bpm: 108, root: 69, mode: 'dorian', lead: 'flute', pad: false, bassStyle: 'pulse', perc: 'hat', ostinato: true,
    chords: [0, 3, 0, 3, 6, 3, 0, 4],
    mel: ['0 . 2 . 4 - 3 2', '3 - - . . . . .', '4 . 6 . 7 - 6 4', '3 - - . . . 2 .', '0 . 2 . 4 - 3 2', '5 - 4 - 3 - . .', '2 . 3 . 4 . 6 .', '7 - - - . . . .'].map(bar),
  },
  level3: { // Ember Reach — E phrygian, tense marimba + low drum
    bpm: 116, root: 64, mode: 'phrygian', lead: 'marimba', pad: true, bassStyle: 'drone', perc: 'kick',
    chords: [0, 1, 0, 1, 5, 1, 0, 1],
    mel: ['0 . 1 . 0 . . 4', '3 . 1 . 0 - . .', '0 . 1 . 3 . 4 .', '5 . 4 . 1 - . .', '7 . 8 . 7 . 4 .', '5 . 4 . 3 . 1 .', '0 . 1 . 3 . 1 .', '0 - - - . . . .'].map(bar),
  },
  level4: { // The Seams — every region's voice in turn, landing in C major
    bpm: 120, root: 72, mode: 'major', lead: 'rotate', pad: true, bassStyle: 'walk', perc: 'mixed', ostinato: true,
    rotate: ['pluck', 'pluck', 'bell', 'bell', 'flute', 'flute', 'marimba', 'musicBox'],
    chords: [0, 5, 3, 4, 0, 5, 1, 4],
    mel: ['0 . 2 . 4 . 7 .', '5 . 4 . 2 - . .', '3 . 5 . 7 . 9 .', '8 - 7 . 4 - . .', '0 . 2 . 4 . 7 .', '9 . 8 . 7 - . .', '8 . 7 . 5 . 4 .', '7 - - - . . . .'].map(bar),
  },
  ending: {
    bpm: 66, root: 72, mode: 'major', lead: 'musicBox', pad: true, bassStyle: 'soft', perc: null,
    chords: [0, 5, 3, 4, 0, 5, 3, 0],
    mel: ['4 . 2 . 4 7 - .', '5 . 4 . 2 . - .', '3 . 5 . 7 . 5 .', '4 - - . 1 . 2 .', '4 . 2 . 4 7 - 8', '9 . 7 . 5 . - .', '8 . 7 . 5 . 4 .', '0 2 4 7 - - - .'].map(bar),
    // the last four notes: one per region voice
    lastVoices: ['pluck', 'bell', 'flute', 'marimba'],
  },
};

/**
 * @param {ReturnType<import('./synth.js').createSynth>} S
 * @param {AudioNode} out music bus input
 * @param {AudioNode} reverbSend
 */
export function createMusic(S, out, reverbSend) {
  const ac = S.ac;
  // chain: song → filter (sidechain) → out ; delay send for frost
  const songGain = ac.createGain();
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = 18000; filter.Q.value = 0.7;
  songGain.connect(filter); filter.connect(out);
  const rv = ac.createGain(); rv.gain.value = 0.22; filter.connect(rv); rv.connect(reverbSend);
  const delay = ac.createDelay(2);
  const fb = ac.createGain(); fb.gain.value = 0.35;
  const wet = ac.createGain(); wet.gain.value = 0;
  delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(filter);

  let song = null, songName = null;
  let step = 0, nextTime = 0, timer = 0;
  let fireDrums = false, gust = false;
  let fadeTimer = 0;

  function midiOf(sg, deg, octave = 0) {
    const mode = MODES[sg.mode];
    const o = Math.floor(deg / 7);
    const i = ((deg % 7) + 7) % 7;
    return sg.root + 12 * (o + octave) + mode[i];
  }

  function scheduleStep(sg, s, t) {
    const sixteenth = 60 / sg.bpm / 4;
    const nb = sg.mel.length;
    const b = Math.floor(s / 16) % nb;
    const k = s % 16;
    const chord = sg.chords[b % sg.chords.length];
    const I = S.inst;
    const lead = songGain;

    // melody (eighth-note tokens)
    if (k % 2 === 0) {
      const toks = sg.mel[b];
      const tk = toks[k / 2];
      if (tk !== '.' && tk !== '-') {
        let len = 1;
        for (let j = k / 2 + 1; j < toks.length && toks[j] === '-'; j++) len++;
        const dur = len * sixteenth * 2;
        let voice = sg.lead;
        if (voice === 'rotate') voice = sg.rotate[b];
        if (sg.lastVoices && b === nb - 1) voice = sg.lastVoices[Math.min(3, k / 2)] || sg.lead;
        const m = midiOf(sg, Number(tk));
        I[voice](lead, t, m, dur);
        if (sg.delay) I[voice](delay, t, m, dur, 0.12);
        if (sg.lead === 'rotate' && b === nb - 1) I.musicBox(lead, t, m + 12, dur, 0.1);
      }
    }
    // pad
    if (sg.pad && k === 0) {
      const barDur = sixteenth * 16;
      const oct = sg.padHigh ? 0 : -1;
      for (const d of [0, 2, 4]) I.pad(lead, t, midiOf(sg, chord + d, oct), barDur * 0.95, 0.035);
    }
    // bass
    const root = midiOf(sg, chord, -2);
    if (sg.bassStyle === 'soft' && k === 0) I.bass(lead, t, root, sixteenth * 12, 0.22);
    else if (sg.bassStyle === 'walk' && (k === 0 || k === 8)) I.bass(lead, t, k === 0 ? root : midiOf(sg, chord + 4, -2), sixteenth * 6, 0.26);
    else if (sg.bassStyle === 'pulse' && k % 4 === 0) I.bass(lead, t, root, sixteenth * 3, 0.2);
    else if (sg.bassStyle === 'drone' && k === 0) I.bass(lead, t, root, sixteenth * 15, 0.24);
    // ostinato arpeggio
    if (sg.ostinato && k % 2 === 0) {
      const pat = [0, 4, 7, 4];
      I.pluck(lead, t, midiOf(sg, chord + pat[(k / 2) % 4], -1), sixteenth * 2, 0.1);
    }
    // percussion
    const p = sg.perc;
    if (p === 'wood') { if (k === 4 || k === 12) I.wood(lead, t); if (k === 14) I.wood(lead, t, 0, 0, 0.08); }
    else if (p === 'shaker') { if (k % 4 === 2) I.shaker(lead, t, 0, 0, 0.03); }
    else if (p === 'hat') { if (k % 2 === 1) I.hat(lead, t, 0, 0, gust ? 0.02 : 0.04); if (k === 0 || k === 10) I.kick(lead, t, 0, 0, 0.25); }
    else if (p === 'kick') { if (k === 0 || k === 6 || k === 10) I.kick(lead, t, 0, 0, 0.4); if (k % 4 === 2) I.hat(lead, t, 0, 0, 0.03); }
    else if (p === 'mixed') { if (k === 0 || k === 8) I.kick(lead, t, 0, 0, 0.3); if (k % 4 === 2) I.hat(lead, t, 0, 0, 0.035); if (k === 12) I.wood(lead, t, 0, 0, 0.1); }
    if (fireDrums && k % 2 === 0) I.kick(lead, t, 0, 0, k % 8 === 0 ? 0.35 : 0.18);
  }

  function tick() {
    if (!song) return;
    if (ac.state !== 'running') return;
    if (nextTime < ac.currentTime - 0.2) nextTime = ac.currentTime + 0.05; // after a suspend
    while (nextTime < ac.currentTime + 0.1) {
      scheduleStep(song, step, nextTime);
      nextTime += 60 / song.bpm / 4;
      step++;
    }
  }

  const M = {
    get name() { return songName; },
    /** Current tonality for in-key SFX. */
    key() { return song || SONGS.title; },
    note(deg, octave = 0) { return midiOf(M.key(), deg, octave); },
    play(name) {
      if (fadeTimer) { clearTimeout(fadeTimer); fadeTimer = 0; }
      if (name === songName) { if (!name) song = null; return; }
      songName = name;
      const now = ac.currentTime;
      songGain.gain.cancelScheduledValues(now);
      songGain.gain.setValueAtTime(songGain.gain.value, now);
      if (!name || !SONGS[name]) {
        songGain.gain.linearRampToValueAtTime(0.0001, now + 0.4);
        song = null;
        return;
      }
      // short crossfade: fade old, start new on the next beat
      songGain.gain.linearRampToValueAtTime(0.0001, now + 0.15);
      songGain.gain.linearRampToValueAtTime(1, now + 0.6);
      song = SONGS[name];
      step = 0;
      nextTime = now + 0.18;
      wet.gain.setValueAtTime(song.delay ? song.delay : 0, now);
      delay.delayTime.setValueAtTime((60 / song.bpm) * 0.75, now);
      fireDrums = false;
      M.setGust(false);
      if (!timer) timer = setInterval(tick, 25);
    },
    fadeOut(sec = 0.6) {
      if (fadeTimer) clearTimeout(fadeTimer);
      songName = null; // so play(sameSong) right after restarts it instead of being dropped
      const now = ac.currentTime;
      songGain.gain.cancelScheduledValues(now);
      songGain.gain.setValueAtTime(songGain.gain.value, now);
      songGain.gain.linearRampToValueAtTime(0.0001, now + sec);
      fadeTimer = setTimeout(() => { fadeTimer = 0; song = null; }, sec * 1000 + 50); // cancelled by any play()
    },
    setGust(on) {
      gust = on;
      const now = ac.currentTime;
      filter.frequency.cancelScheduledValues(now);
      filter.frequency.setValueAtTime(filter.frequency.value, now);
      filter.frequency.exponentialRampToValueAtTime(on ? 900 : 18000, now + (on ? 0.15 : 0.4));
    },
    setFire(on) { fireDrums = on; },
    /** brief low-pass dip (death) */
    dip(sec = 0.5) {
      const now = ac.currentTime;
      filter.frequency.cancelScheduledValues(now);
      filter.frequency.setValueAtTime(500, now);
      filter.frequency.exponentialRampToValueAtTime(gust ? 900 : 18000, now + sec);
    },
    stop() { M.play(null); },
  };
  return M;
}

// Audio facade: buses, unlock-on-gesture, mute, focus suspend, event routing (plan §5.6, §8).
import { createSynth } from './synth.js';
import { createMusic } from './music.js';
import { createSfx } from './sfx.js';

const MASTER = 0.8, MUSIC = 0.45, SFX = 0.7;

/** @param {{muted?:boolean}} [opts] */
export function createAudio(opts = {}) {
  /** @type {AudioContext|null} */
  let ac = null;
  let master, musicBus, sfxBus, S, M, X;
  let muted = !!opts.muted;
  let wantSong = null;
  let ducked = false;
  let suspendedByBlur = false;
  const fireOn = new Set();

  function build() {
    const Ctor = window.AudioContext || /** @type {any} */ (window).webkitAudioContext;
    if (!Ctor) return false;
    ac = new Ctor();
    S = createSynth(ac);
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 4;
    comp.attack.value = 0.004; comp.release.value = 0.2;
    master = ac.createGain();
    master.gain.value = muted ? 0 : MASTER;
    master.connect(comp); comp.connect(ac.destination);
    const reverb = ac.createConvolver();
    reverb.buffer = S.makeImpulse(1.6);
    const rvGain = ac.createGain(); rvGain.gain.value = 0.5;
    reverb.connect(rvGain); rvGain.connect(master);
    musicBus = ac.createGain(); musicBus.gain.value = MUSIC; musicBus.connect(master);
    sfxBus = ac.createGain(); sfxBus.gain.value = SFX; sfxBus.connect(master);
    const sfxRv = ac.createGain(); sfxRv.gain.value = 0.15; sfxBus.connect(sfxRv); sfxRv.connect(reverb);
    M = createMusic(S, musicBus, reverb);
    X = createSfx(S, sfxBus, M);
    return true;
  }

  const A = {
    get unlocked() { return !!ac && ac.state === 'running'; },
    get muted() { return muted; },
    /** Call on the first key/click (autoplay policy). Safe to call repeatedly. */
    unlock() {
      try {
        if (!ac && !build()) return;
        if (ac.state === 'suspended' && !suspendedByBlur) ac.resume();
        if (wantSong !== M.name) M.play(wantSong);
      } catch (err) { console.warn('[audio] unavailable', err); }
    },
    setMuted(v) {
      muted = !!v;
      if (master && ac) {
        const t = ac.currentTime;
        master.gain.cancelScheduledValues(t);
        master.gain.setValueAtTime(master.gain.value, t);
        master.gain.linearRampToValueAtTime(muted ? 0 : MASTER, t + 0.08);
      }
    },
    toggleMute() { A.setMuted(!muted); return muted; },
    /** Focus loss → suspend; focus back → resume (only if previously unlocked). */
    suspend() { if (ac && ac.state === 'running') { suspendedByBlur = true; ac.suspend(); } },
    resume() { if (ac && suspendedByBlur) { suspendedByBlur = false; ac.resume(); } },
    /** Select a song: 'title' | 'level0'..'level4' | 'ending' | null */
    music(name) {
      wantSong = name;
      if (M) M.play(name);
    },
    duck(on) {
      ducked = !!on;
      if (!musicBus) return;
      const t = ac.currentTime;
      musicBus.gain.cancelScheduledValues(t);
      musicBus.gain.setValueAtTime(musicBus.gain.value, t);
      musicBus.gain.linearRampToValueAtTime(ducked ? MUSIC * 0.35 : MUSIC, t + 0.2);
    },
    ui(name) { if (X && ac.state === 'running') X.ui(name); },
    /** Route a core event (sound fires at ctx.currentTime: zero scheduling delay). */
    event(e) {
      if (!X || ac.state !== 'running') return;
      switch (e.type) {
        case 'gust': M.setGust(true); break;
        case 'windCalm': case 'windWarn': M.setGust(false); break;
        case 'fireOn': fireOn.add(e.group); M.setFire(true); break;
        case 'fireOff': fireOn.delete(e.group); M.setFire(fireOn.size > 0); break;
        case 'levelStart': case 'respawn': fireOn.clear(); M.setFire(false); M.setGust(false); break;
        case 'levelComplete': wantSong = null; break; // the fanfare's fade must not be undone by unlock()
        default: break;
      }
      X.event(e);
    },
  };
  return A;
}

// Procedural Web Audio: sound effects plus a gentle looping background tune.
// No audio files required.

const midi = n => 440 * Math.pow(2, (n - 69) / 12);

// Four-bar loop: C - Am - F - G, each chord as MIDI notes (root first).
const CHORDS = [
  [48, 60, 64, 67],
  [45, 57, 60, 64],
  [41, 57, 60, 65],
  [43, 55, 59, 62]
];
const BPM = 92;
const BEAT = 60 / BPM;
const EIGHTH = BEAT / 2;
const LOOKAHEAD = 0.35;   // seconds scheduled ahead
const TICK_MS = 100;
// Arpeggio pattern over the chord's upper notes (indexes into chord, 8 eighths per bar).
const ARP = [1, 2, 3, 2, 1, 3, 2, 3];

export default class AudioManager {
  constructor() {
    this.ctx = null;
    this.sfxVol = 0.8;
    this.musicVol = 0.35;
    this.musicOn = false;
  }

  init() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      try { this.ctx = new Ctx(); } catch (e) { return; }
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxVol;
      this.sfxGain.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicVol;
      this.musicGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    if (this.musicVol > 0) this.startMusic();
  }

  setVolumes(sfx, music) {
    this.sfxVol = sfx;
    this.musicVol = music;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.sfxGain.gain.setTargetAtTime(sfx, t, 0.05);
    this.musicGain.gain.setTargetAtTime(music, t, 0.05);
    if (music > 0) this.startMusic();
    else this.stopMusic();
  }

  // --- effects ---
  tone(freq, dur, type = 'sine', vol = 0.12, delay = 0, out = this.sfxGain) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    this.note(freq, t, dur, type, vol, out);
  }

  note(freq, t, dur, type, vol, out, attack = 0.01) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain); gain.connect(out);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  play(name) {
    switch (name) {
      case 'beep':    this.tone(880, 0.08, 'square', 0.06); break;
      case 'scan':    this.tone(1200, 0.05, 'sine', 0.08); break;
      case 'success': this.tone(660, 0.10); this.tone(880, 0.12, 'sine', 0.1, 0.09); this.tone(1100, 0.16, 'sine', 0.1, 0.18); break;
      case 'error':   this.tone(180, 0.25, 'sawtooth', 0.12); this.tone(130, 0.30, 'sawtooth', 0.1, 0.10); break;
      case 'pick':    this.tone(320, 0.07, 'triangle', 0.09); break;
      case 'place':   this.tone(240, 0.09, 'triangle', 0.09); break;
      case 'coin':    this.tone(1500, 0.05, 'square', 0.05); this.tone(2000, 0.05, 'square', 0.04, 0.05); break;
      case 'cash':    this.tone(520, 0.06, 'square', 0.06); this.tone(780, 0.08, 'square', 0.05, 0.06); break;
      case 'alarm':   for (let i = 0; i < 4; i++) { this.tone(950, 0.12, 'square', 0.07, i * 0.22); this.tone(700, 0.1, 'square', 0.06, i * 0.22 + 0.11); } break;
      case 'splash':  this.tone(400, 0.18, 'sine', 0.08); this.tone(260, 0.22, 'triangle', 0.06, 0.05); break;
      case 'mop':     this.tone(520, 0.08, 'triangle', 0.07); this.tone(620, 0.08, 'triangle', 0.07, 0.09); break;
      case 'goal':    this.tone(523, 0.1); this.tone(659, 0.1, 'sine', 0.1, 0.1); this.tone(784, 0.1, 'sine', 0.1, 0.2); this.tone(1047, 0.25, 'sine', 0.12, 0.3); break;
      case 'delivery':this.tone(300, 0.15, 'sine', 0.1); this.tone(400, 0.20, 'sine', 0.1, 0.14); break;
      default: break;
    }
  }

  // --- music: a look-ahead scheduler queues notes slightly in the future ---
  startMusic() {
    if (!this.ctx || this.musicOn) return;
    this.musicOn = true;
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.schedule(), TICK_MS);
  }

  stopMusic() {
    this.musicOn = false;
    clearInterval(this.timer);
  }

  schedule() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const out = this.musicGain;
    // If the timer fired late (e.g. a throttled background tab), skip the steps whose
    // time has passed instead of playing them all at once.
    const behind = this.ctx.currentTime - this.nextTime;
    if (behind > 0) {
      const missed = Math.ceil(behind / EIGHTH);
      this.step += missed;
      this.nextTime += missed * EIGHTH;
    }
    while (this.nextTime < this.ctx.currentTime + LOOKAHEAD) {
      const bar = Math.floor(this.step / 8) % CHORDS.length;
      const pos = this.step % 8;
      const chord = CHORDS[bar];
      const t = this.nextTime;
      if (pos === 0) {
        // soft pad for the whole bar + bass root
        for (const n of chord.slice(1)) this.note(midi(n), t, BEAT * 4, 'triangle', 0.035, out, 0.35);
        this.note(midi(chord[0]), t, BEAT * 1.6, 'sine', 0.11, out, 0.02);
      }
      if (pos === 4) this.note(midi(chord[0] + 7), t, BEAT * 1.4, 'sine', 0.07, out, 0.02);
      // light arpeggio an octave up, skipping some steps for breathing room
      if (pos !== 7) this.note(midi(chord[ARP[pos]] + 12), t, EIGHTH * 1.6, 'sine', 0.025, out, 0.01);
      this.nextTime += EIGHTH;
      this.step++;
    }
  }
}

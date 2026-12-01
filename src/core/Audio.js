// Procedural Web Audio sound effects — no audio files required.
export default class AudioManager {
  constructor() { this.ctx = null; }

  init() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      try { this.ctx = new Ctx(); } catch (e) { return; }
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  tone(freq, dur, type = 'sine', vol = 0.12, delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain); gain.connect(this.ctx.destination);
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
}

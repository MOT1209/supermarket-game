import { clamp } from '../utils/math.js';

import TouchControls, { isTouchDevice } from './TouchControls.js';

export default class Input {
  constructor(game) {
    this.game = game;
    this.keys = {};
    // Touch devices have no pointer lock: on-screen controls drive the game instead.
    this.touch = isTouchDevice() ? new TouchControls(game) : null;
    this.attach();
  }

  // Combined movement from keys and the touch joystick: x = strafe, y = forward(-)/back(+).
  moveAxis(out) {
    const k = this.keys;
    out.x = (k['d'] || k['arrowright'] ? 1 : 0) - (k['a'] || k['arrowleft'] ? 1 : 0);
    out.y = (k['s'] || k['arrowdown'] ? 1 : 0) - (k['w'] || k['arrowup'] ? 1 : 0);
    if (this.touch) { out.x += this.touch.move.x; out.y += this.touch.move.y; }
    return out;
  }

  get sprinting() { return !!this.keys['shift'] || (this.touch ? this.touch.sprint : false); }

  attach() {
    addEventListener('keydown', e => {
      const k = e.key.toLowerCase();
      this.keys[k] = true;
      if (k === 'escape') this.game.onEscape();
      if (k === 'e' && this.game.mode === 'playing') this.game.onInteract();
      if (k === 'q' && this.game.mode === 'playing') this.game.onDrop();
      if (k === 'm' && this.game.mode === 'playing') this.game.minimap.toggle();
    });
    addEventListener('keyup', e => { this.keys[e.key.toLowerCase()] = false; });
    addEventListener('blur', () => { this.keys = {}; });
    addEventListener('mousemove', e => {
      if (document.pointerLockElement !== this.game.renderer.domElement || this.game.mode !== 'playing') return;
      const p = this.game.player;
      p.yaw -= e.movementX * this.game.state.sensitivity;
      p.pitch -= e.movementY * this.game.state.sensitivity;
      p.pitch = clamp(p.pitch, -1.4, 1.4);
    });
    document.addEventListener('pointerlockchange', () => this.onLockChange());
  }

  onLockChange() {
    const locked = document.pointerLockElement === this.game.renderer.domElement;
    if (locked) {
      if (this.game.mode === 'paused') {
        this.game.mode = 'playing';
        this.game.ui.hide('pause');
      }
      this.game.audio.init();
    } else if (this.game.mode === 'playing') {
      this.game.mode = 'paused';
      this.game.ui.showPauseSettings();
    }
  }

  requestLock() {
    if (this.game.mode !== 'playing' || this.touch) return;
    const el = this.game.renderer.domElement;
    if (el.requestPointerLock) {
      const r = el.requestPointerLock();
      if (r && typeof r.catch === 'function') r.catch(() => {});
    }
  }

  exitLock() {
    if (this.touch) this.touch.reset();
    if (document.pointerLockElement) document.exitPointerLock();
  }

  isDown(...keys) { return keys.some(k => this.keys[k]); }
}

import {
  clampPitch,
  describeLockError,
  isEditableTarget,
  isSprinting,
  normalizeEventKey,
  normalizeKey,
  readAxes
} from './controls.js';
import TouchControls from '../ui/TouchControls.js';

const MOVEMENT_KEYS = new Set([
  'w',
  'a',
  's',
  'd',
  'arrowup',
  'arrowdown',
  'arrowleft',
  'arrowright'
]);
const ACTION_KEYS = new Set(['e', 'q', 'l', 'b', 'm', 'r', 'x', 'f', 'g']);

export default class Input {
  constructor(game) {
    this.game = game;
    this.keys = Object.create(null);
    this.locked = document.pointerLockElement === game.renderer.domElement;
    this.lastUnlockAt = 0;
    this.touch = new TouchControls(game, this);
    this.attach();
  }

  get wantsPointerLock() {
    return !this.touch.enabled;
  }

  attach() {
    addEventListener('keydown', (e) => this.onKeyDown(e));
    addEventListener('keyup', (e) => this.onKeyUp(e));
    addEventListener('blur', () => this.onFocusLost());
    addEventListener('focus', () => this.clearKeys());
    addEventListener('pagehide', () => this.onFocusLost());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.onFocusLost();
    });
    addEventListener('mousemove', (e) => this.onMouseMove(e));
    document.addEventListener('pointerlockchange', () => this.onLockChange());
    document.addEventListener('pointerlockerror', () => {
      this.onLockError({ name: 'NotAllowedError' });
    });

    // A canvas click is a natural retry point after a denied lock request.
    this.game.renderer.domElement.addEventListener('click', () => {
      if (this.game.mode === 'playing' && !this.locked && this.wantsPointerLock) this.requestLock();
    });
  }

  onKeyDown(e) {
    const k = normalizeEventKey(e);

    // Escape must work even while an input is focused (terminal/checkout).
    if (k === 'escape') {
      e.preventDefault();
      this.game.onEscape();
      return;
    }

    if (isEditableTarget(e.target)) return;

    // Shift is a held modifier, so it must be tracked like a movement key.
    if (k === 'shift') {
      if (this.game.mode !== 'playing') return;
      e.preventDefault();
      this.keys.shift = true;
      return;
    }

    if (MOVEMENT_KEYS.has(k)) {
      if (this.game.mode !== 'playing') return;
      e.preventDefault();
      this.keys[k] = true;
      return;
    }

    if (e.repeat || this.game.mode !== 'playing') return;
    if (!ACTION_KEYS.has(k)) return;
    if (k === 'e') this.game.onPrimaryAction();
    else if (k === 'q') this.game.onDrop();
    else if (k === 'l' && this.wantsPointerLock && !this.locked) this.requestLock();
    else if (k === 'b') this.game.buildSystem?.toggle();
    else if (k === 'r') {
      if (this.game.buildSystem?.enabled) this.game.buildSystem.rotate();
    } else if (k === 'f') {
      if (this.game.buildSystem?.enabled) this.game.buildSystem.removeAtLook();
    } else if (k === 'g') {
      if (this.game.buildSystem?.enabled) this.game.buildSystem.startMove();
    } else if (k === 'x') {
      if (this.game.buildSystem?.enabled) this.game.buildSystem.cancel();
    } else if (k === 'm') this.game.ui?.toggleCityUI?.();
  }

  onKeyUp(e) {
    delete this.keys[normalizeEventKey(e)];
  }

  onFocusLost() {
    this.clearKeys();
    if (this.game.mode === 'playing') this.game.pauseGame();
  }

  clearKeys() {
    this.keys = Object.create(null);
    this.touch.reset();
  }

  getMoveAxes() {
    return readAxes(this.keys, this.touch.axes);
  }

  isSprinting() {
    return isSprinting(this.keys, this.touch.sprint);
  }

  onMouseMove(e) {
    if (!this.locked || !this.wantsPointerLock || this.game.mode !== 'playing') return;
    this.applyLook(e.movementX || 0, e.movementY || 0);
  }

  applyLook(dx, dy, scale = 1) {
    if (this.game.mode !== 'playing') return;
    const p = this.game.player;
    const sensitivity = this.game.state.sensitivity * scale;
    p.yaw -= dx * sensitivity;
    p.pitch = clampPitch(p.pitch - dy * sensitivity);
  }

  onLockChange() {
    const locked = document.pointerLockElement === this.game.renderer.domElement;
    this.locked = locked;

    if (locked) {
      this.game.ui.hideLockError();
      this.game.audio.init();
      return;
    }

    this.lastUnlockAt = performance.now();
    this.clearKeys();
    if (this.game.mode !== 'playing' || !this.wantsPointerLock) return;
    // Focus loss is a genuine pause (handled by blur/visibilitychange). A
    // released mouse while the window still has focus is recoverable: keep the
    // game playable with the keyboard and let the player click to recapture it.
    if (document.hidden || !document.hasFocus()) return;
    this.game.ui.showLockError(
      'Mouse look released. Click the game to recapture it — WASD still works.'
    );
  }

  onLockError(error) {
    this.locked = false;
    console.warn('[Input] Pointer lock failed:', error);
    this.game.ui.showLockError(describeLockError(error));
    // Do not pause here. A browser can refuse pointer lock during its Escape
    // cooldown; pausing would leave keyboard movement disabled with no clear
    // recovery. The player can click the canvas to retry mouse look.
  }

  // Explicit retry from a click, Escape or the resume flow. Failure is shown
  // non-fatally by onLockError; play continues with keyboard controls.
  restoreLock() {
    if (!this.wantsPointerLock || this.game.mode !== 'playing') return false;
    if (document.pointerLockElement === this.game.renderer.domElement) return true;
    return this.requestLock();
  }

  requestLock() {
    if (!this.wantsPointerLock || this.game.mode !== 'playing') {
      if (!this.wantsPointerLock) this.game.ui.hideLockError();
      return false;
    }
    const el = this.game.renderer.domElement;
    if (!el.requestPointerLock) {
      this.onLockError({ name: 'NotFoundError' });
      return false;
    }
    try {
      const result = el.requestPointerLock();
      if (result && typeof result.catch === 'function')
        result.catch((err) => this.onLockError(err));
      return true;
    } catch (err) {
      this.onLockError(err);
      return false;
    }
  }

  exitLock() {
    if (document.pointerLockElement === this.game.renderer.domElement) document.exitPointerLock();
  }

  justUnlocked() {
    return performance.now() - this.lastUnlockAt < 300;
  }

  isDown(...keys) {
    return keys.some((k) => this.keys[normalizeKey(k)]);
  }
}

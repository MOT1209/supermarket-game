import { t } from '../i18n/i18n.js';

// On-screen controls for phones and tablets: a floating joystick on the left
// half, drag-to-look on the right half, and action buttons.
const STICK_RADIUS = 55;
const LOOK_SPEED = 3.2; // multiplies the mouse sensitivity setting

export const isTouchDevice = () =>
  typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

export default class TouchControls {
  constructor(game) {
    this.game = game;
    this.move = { x: 0, y: 0 };
    this.stickId = null;
    this.lookId = null;
    this.build();
    this.bind();
  }

  build() {
    const root = document.createElement('div');
    root.id = 'touch';
    root.innerHTML = `
      <div id="stickBase"><div id="stickKnob"></div></div>
      <div id="touchButtons">
        <button class="tbtn big" id="tInteract">E</button>
        <button class="tbtn" id="tDrop">Q</button>
        <button class="tbtn" id="tMap">🗺</button>
        <button class="tbtn" id="tPause">⏸</button>
      </div>`;
    document.body.appendChild(root);
    this.root = root;
    this.base = root.querySelector('#stickBase');
    this.knob = root.querySelector('#stickKnob');
    document.body.classList.add('touch');
    const hint = document.getElementById('hint');
    hint.dataset.i18nHtml = 'hint.touch';
    hint.innerHTML = t('hint.touch');
  }

  bind() {
    const g = this.game;
    const tap = (id, fn) => {
      const el = document.getElementById(id);
      el.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); if (g.mode === 'playing') fn(); }, { passive: false });
    };
    tap('tInteract', () => g.onInteract());
    tap('tDrop', () => g.onDrop());
    tap('tMap', () => g.minimap.toggle());
    tap('tPause', () => g.pause());

    const canvas = g.renderer.domElement;
    canvas.addEventListener('touchstart', e => this.onStart(e), { passive: false });
    canvas.addEventListener('touchmove', e => this.onMove(e), { passive: false });
    canvas.addEventListener('touchend', e => this.onEnd(e));
    canvas.addEventListener('touchcancel', e => this.onEnd(e));
  }

  onStart(e) {
    e.preventDefault();
    if (this.game.mode !== 'playing') return;
    this.game.audio.init();
    for (const t of e.changedTouches) {
      if (t.clientX < innerWidth * 0.45 && this.stickId === null) {
        this.stickId = t.identifier;
        this.cx = t.clientX; this.cy = t.clientY;
        this.base.style.left = (t.clientX - STICK_RADIUS) + 'px';
        this.base.style.top = (t.clientY - STICK_RADIUS) + 'px';
        this.base.classList.add('on');
        this.setKnob(0, 0);
      } else if (this.lookId === null) {
        this.lookId = t.identifier;
        this.lx = t.clientX; this.ly = t.clientY;
      }
    }
  }

  onMove(e) {
    e.preventDefault();
    const g = this.game;
    for (const t of e.changedTouches) {
      if (t.identifier === this.stickId) {
        let dx = t.clientX - this.cx, dy = t.clientY - this.cy;
        const d = Math.hypot(dx, dy);
        if (d > STICK_RADIUS) { dx *= STICK_RADIUS / d; dy *= STICK_RADIUS / d; }
        this.setKnob(dx, dy);
        this.move.x = dx / STICK_RADIUS;
        this.move.y = dy / STICK_RADIUS;
      } else if (t.identifier === this.lookId && g.mode === 'playing') {
        const s = g.state.sensitivity * LOOK_SPEED;
        g.player.yaw -= (t.clientX - this.lx) * s;
        g.player.pitch = Math.max(-1.4, Math.min(1.4, g.player.pitch - (t.clientY - this.ly) * s));
        this.lx = t.clientX; this.ly = t.clientY;
      }
    }
  }

  onEnd(e) {
    for (const t of e.changedTouches) {
      if (t.identifier === this.stickId) {
        this.stickId = null;
        this.move.x = this.move.y = 0;
        this.base.classList.remove('on');
      } else if (t.identifier === this.lookId) {
        this.lookId = null;
      }
    }
  }

  setKnob(dx, dy) { this.knob.style.transform = `translate(${dx}px, ${dy}px)`; }

  // Pushing the stick to the edge sprints.
  get sprint() { return Math.hypot(this.move.x, this.move.y) > 0.95; }

  reset() {
    this.stickId = this.lookId = null;
    this.move.x = this.move.y = 0;
    this.base.classList.remove('on');
  }
}

// Top-down store map: shelves coloured by stock, boxes, spills, customers, player.
const MIN_X = -16, MAX_X = 16, MIN_Z = -12.5, MAX_Z = 19.5;
const SCALE = 5.4; // px per metre
const W = Math.round((MAX_X - MIN_X) * SCALE);
const H = Math.round((MAX_Z - MIN_Z) * SCALE);
const REFRESH = 0.1;

const px = x => (x - MIN_X) * SCALE;
const pz = z => (z - MIN_Z) * SCALE;

export default class Minimap {
  constructor(game) {
    this.game = game;
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'minimap';
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.canvas.width = W * dpr;
    this.canvas.height = H * dpr;
    this.canvas.style.width = W + 'px';
    this.canvas.style.height = H + 'px';
    this.ctx = this.canvas.getContext('2d');
    this.ctx.scale(dpr, dpr);
    document.getElementById('hud').appendChild(this.canvas);
    this.timer = 0;
    this.time = 0;
    this.setVisible(game.state.showMinimap !== false);
  }

  setVisible(v) {
    this.visible = v;
    this.canvas.style.display = v ? 'block' : 'none';
  }

  toggle() {
    this.game.state.showMinimap = !this.visible;
    this.setVisible(!this.visible);
    this.game.save();
  }

  update(dt) {
    this.time += dt;
    if (!this.visible) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = REFRESH;
    this.draw();
  }

  rect(x, z, w, d, fill, stroke) {
    const c = this.ctx;
    c.fillStyle = fill;
    c.fillRect(px(x - w / 2), pz(z - d / 2), w * SCALE, d * SCALE);
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = 1.5; c.strokeRect(px(x - w / 2), pz(z - d / 2), w * SCALE, d * SCALE); }
  }

  dot(x, z, r, fill) {
    const c = this.ctx;
    c.fillStyle = fill;
    c.beginPath();
    c.arc(px(x), pz(z), r, 0, Math.PI * 2);
    c.fill();
  }

  draw() {
    const { ctx: c, game } = this;
    const { runtime, player } = game;
    c.clearRect(0, 0, W, H);
    // Yard, store floor, walls with the entrance gap.
    c.fillStyle = 'rgba(64,84,52,.85)'; c.fillRect(0, 0, W, H);
    this.rect(0, 0, 24, 24, 'rgba(150,162,170,.9)');
    c.strokeStyle = '#e8efe6'; c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(px(-2.5), pz(12)); c.lineTo(px(-12), pz(12)); c.lineTo(px(-12), pz(-12));
    c.lineTo(px(12), pz(-12)); c.lineTo(px(12), pz(12)); c.lineTo(px(2.5), pz(12));
    c.stroke();
    this.rect(0, 16, 6, 5, 'rgba(43,122,61,.55)');          // delivery zone
    this.rect(-10, 16, 2.2, 1.4, '#2f6b40', '#9fe0b0');     // dumpster
    this.rect(7, 8, 2.6, 1.1, '#2f74c9', '#a8d0ff');        // register
    this.rect(-7, 8, 1.2, 0.8, '#8b5fb0', '#d9b8ff');       // terminal

    for (const sh of runtime.shelves) {
      const [x, z] = game.spot(sh.spot);
      const ratio = sh.stock / sh.capacity;
      const fill = sh.stock === 0 ? '#e0483a' : ratio < 0.34 ? '#f0b429' : '#4fc46a';
      this.rect(x, z, 2.2, 1, fill, sh.fridge ? '#bfe6f5' : null);
    }
    for (const s of runtime.spills) this.dot(s.group.position.x, s.group.position.z, 4, '#5fb8e8');
    for (const b of runtime.boxes) {
      if (b === runtime.carried) continue;
      const p = b.group.position;
      this.rect(p.x, p.z, 0.9, 0.9, b.trash ? '#8a8f94' : '#c8955a');
    }
    const blink = Math.sin(this.time * 10) > 0;
    for (const cu of runtime.customers) {
      const p = cu.group.position;
      const color = cu.state === 'flee' ? (blink ? '#ff3b30' : '#ffffff')
        : (cu.state === 'queue' || cu.state === 'wait') ? '#ffd76b' : '#f2f2f2';
      this.dot(p.x, p.z, cu.state === 'flee' ? 3.6 : 2.6, color);
    }

    // Player arrow pointing where the camera looks.
    const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
    const x = px(player.pos.x), z = pz(player.pos.z), s = 7;
    c.fillStyle = '#ffffff'; c.strokeStyle = '#0a0f14'; c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(x + fx * s, z + fz * s);
    c.lineTo(x - fx * s * 0.6 - fz * s * 0.6, z - fz * s * 0.6 + fx * s * 0.6);
    c.lineTo(x - fx * s * 0.6 + fz * s * 0.6, z - fz * s * 0.6 - fx * s * 0.6);
    c.closePath(); c.fill(); c.stroke();
  }
}

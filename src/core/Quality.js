import * as THREE from 'three';

// Graphics presets. Pixel ratio and shadows are the two biggest GPU costs.
export const QUALITY = {
  low:    { label: 'Low',    maxDpr: 1,   shadows: false, shadowType: THREE.PCFShadowMap,     shadowSize: 512 },
  medium: { label: 'Medium', maxDpr: 1.5, shadows: true,  shadowType: THREE.PCFShadowMap,     shadowSize: 1024 },
  high:   { label: 'High',   maxDpr: 2,   shadows: true,  shadowType: THREE.PCFSoftShadowMap, shadowSize: 2048 }
};

export const DEFAULT_QUALITY = 'medium';

export function applyQuality(game, level) {
  const q = QUALITY[level] || QUALITY[DEFAULT_QUALITY];
  const { renderer, scene, lighting } = game;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q.maxDpr));

  const sm = renderer.shadowMap;
  const shadowChanged = sm.enabled !== q.shadows || sm.type !== q.shadowType;
  sm.enabled = q.shadows;
  sm.type = q.shadowType;

  const shadow = lighting.sun.shadow;
  if (shadow.mapSize.x !== q.shadowSize) {
    shadow.mapSize.set(q.shadowSize, q.shadowSize);
    if (shadow.map) { shadow.map.dispose(); shadow.map = null; }
  }
  // Shadow on/off and type are compiled into shaders, so materials must rebuild.
  if (shadowChanged) {
    scene.traverse(o => {
      if (!o.material) return;
      (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.needsUpdate = true; });
    });
  }
}

// Small on-screen FPS readout, refreshed twice a second.
export class FpsMeter {
  constructor() {
    this.el = document.createElement('div');
    this.el.id = 'fps';
    this.el.style.display = 'none';
    document.body.appendChild(this.el);
    this.frames = 0;
    this.acc = 0;
  }

  setVisible(v) { this.el.style.display = v ? 'block' : 'none'; }

  tick(dt) {
    if (this.el.style.display === 'none') return;
    this.frames++;
    this.acc += dt;
    if (this.acc >= 0.5) {
      this.el.textContent = `${Math.round(this.frames / this.acc)} FPS`;
      this.frames = 0;
      this.acc = 0;
    }
  }
}

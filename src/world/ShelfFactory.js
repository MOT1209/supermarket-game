import * as THREE from 'three';
import { PRODUCTS, SHELF_SPOTS } from '../data/products.js';
import { labelTexture } from '../utils/textures.js';
import { t, productName } from '../i18n/i18n.js';

// One geometry + material per product type, shared by every shelf. Never disposed.
const productParts = {};

function productGeometry(shape) {
  switch (shape) {
    case 'carton': return new THREE.BoxGeometry(0.32, 0.44, 0.24);
    case 'loaf':   return new THREE.BoxGeometry(0.4, 0.22, 0.24);
    case 'sphere': return new THREE.SphereGeometry(0.16, 8, 8);
    case 'bottle': return new THREE.CylinderGeometry(0.1, 0.1, 0.42, 10);
    case 'can':    return new THREE.CylinderGeometry(0.12, 0.12, 0.34, 10);
    case 'wedge':  return new THREE.BoxGeometry(0.34, 0.2, 0.3);
    case 'bag':    return new THREE.BoxGeometry(0.34, 0.4, 0.12);
    default:       return new THREE.BoxGeometry(0.3, 0.35, 0.25);
  }
}

function getProductParts(pid) {
  if (productParts[pid]) return productParts[pid];
  const p = PRODUCTS[pid];
  const parts = [{
    geo: productGeometry(p.shape),
    mat: new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.6 }),
    y: 0
  }];
  if (p.shape === 'bottle' || p.shape === 'can') {
    const r = p.shape === 'can' ? 0.12 : 0.06;
    parts.push({
      geo: new THREE.CylinderGeometry(r, r, 0.04, 8),
      mat: new THREE.MeshStandardMaterial({ color: 0xdddddd, metalness: 0.5 }),
      y: p.shape === 'can' ? 0.19 : 0.23
    });
  }
  return (productParts[pid] = parts);
}

const COLS = 4, ROWS = 3;
const _m = new THREE.Matrix4();

// Each shelf owns one InstancedMesh per product part (body, cap). Restocking only
// changes the instance count, so nothing is allocated or leaked per pickup.
function makeShelfProducts(pid, capacity) {
  const group = new THREE.Group();
  const max = Math.max(capacity, COLS * ROWS);
  for (const part of getProductParts(pid)) {
    const im = new THREE.InstancedMesh(part.geo, part.mat, max);
    im.userData.offsetY = part.y;
    im.count = 0;
    // r160 caches the instanced bounding sphere once; with a changing count
    // that cache goes stale, so skip culling (only one per shelf part).
    im.frustumCulled = false;
    im.raycast = () => {}; // the shelf frame is enough to aim at
    group.add(im);
  }
  return group;
}

export const shelfPrompt = sh => {
  const base = t('prompt.shelf', { name: productName(sh.productId), stock: sh.stock, cap: sh.capacity });
  return PRODUCTS[sh.productId].cold && !sh.fridge ? `${base} ${t('prompt.needsFridge')}` : base;
};

export function refreshShelfVisual(spot, group, shd, game) {
  const found = game.runtime.shelves.find(s => s.spot === spot);
  const sh = shd || found;
  const g = group || (found && found.group);
  if (!g || !sh) return;
  const n = Math.min(sh.stock, sh.capacity, COLS * ROWS);
  for (const im of g.userData.products.children) {
    for (let i = 0; i < n; i++) {
      const col = i % COLS, row = Math.floor(i / COLS);
      _m.makeTranslation(-0.72 + col * 0.48, 0.42 + row * 0.7 + im.userData.offsetY, 0);
      im.setMatrixAt(i, _m);
    }
    im.count = n;
    im.instanceMatrix.needsUpdate = true;
  }
}

export function createShelfMesh(shd, game) {
  const [x, z] = SHELF_SPOTS[shd.spot];
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const frameMat = new THREE.MeshStandardMaterial({
    color: shd.fridge ? 0x9fb7c4 : 0x8a6b4a,
    roughness: 0.7,
    metalness: shd.fridge ? 0.3 : 0
  });
  const sideGeo = new THREE.BoxGeometry(0.12, 2.4, 0.9);
  const s1 = new THREE.Mesh(sideGeo, frameMat);
  const s2 = new THREE.Mesh(sideGeo, frameMat);
  s1.position.set(-1.05, 1.2, 0); s2.position.set(1.05, 1.2, 0);
  s1.castShadow = s2.castShadow = true;
  g.add(s1, s2);
  for (const y of [0.25, 0.95, 1.65, 2.3]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.08, 0.9), frameMat);
    b.position.set(0, y, 0); b.castShadow = b.receiveShadow = true; g.add(b);
  }
  const back = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.4, 0.08), frameMat);
  back.position.set(0, 1.2, -0.45); g.add(back);
  if (shd.fridge) {
    const gl = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 1.55, 0.05),
      new THREE.MeshStandardMaterial({ color: 0xbfe6f5, transparent: true, opacity: 0.18 })
    );
    gl.position.set(0, 1.3, 0.48); g.add(gl);
  }
  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(1.8, 0.45),
    new THREE.MeshBasicMaterial({ map: labelTexture(productName(shd.productId), PRODUCTS[shd.productId].color) })
  );
  label.position.set(0, 2.62, 0.2);
  g.add(label);
  g.userData.label = label;
  g.userData.products = makeShelfProducts(shd.productId, shd.capacity);
  g.add(g.userData.products);
  game.scene.add(g);
  game.world.tagInteract(g, 'shelf', shelfPrompt(shd));
  refreshShelfVisual(shd.spot, g, shd, game);
  return g;
}

// Redraw a shelf's 3D product label (after a language change).
export function relabelShelf(sh) {
  const label = sh.group.userData.label;
  if (!label) return;
  label.material.map.dispose();
  label.material.map = labelTexture(productName(sh.productId), PRODUCTS[sh.productId].color);
  label.material.needsUpdate = true;
}

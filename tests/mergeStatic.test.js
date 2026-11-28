import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { mergeStaticMeshes } from '../src/utils/mergeStatic.js';

function mesh(color, x, extra = {}) {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra })
  );
  m.position.x = x;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

test('merges static meshes sharing a material and keeps their placement', () => {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ color: 0x4a8f62 });
  const a = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
  const b = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
  a.position.x = -2;
  b.position.x = 2;
  group.add(a, b);

  const result = mergeStaticMeshes(group);
  assert.equal(result.merged, 1);
  assert.equal(result.removed, 2);
  assert.equal(group.children.length, 1);
  const merged = group.children[0];
  assert.ok(merged.isMesh);
  assert.equal(merged.material, material);
  const box = new THREE.Box3().setFromObject(merged);
  assert.ok(box.min.x <= -2.5 + 1e-6);
  assert.ok(box.max.x >= 2.5 - 1e-6);
});

test('vertex-colour mode merges across materials, skips transparent and tagged objects', () => {
  const group = new THREE.Group();
  const a = mesh(0xff0000, -1);
  const b = mesh(0x00ff00, 0);
  const c = mesh(0x0000ff, 1);
  const glass = mesh(0xffffff, 3, { transparent: true, opacity: 0.3 });
  const dynamic = new THREE.Group();
  dynamic.userData.dynamic = true;
  dynamic.add(mesh(0xffff00, 5));
  group.add(a, b, c, glass, dynamic);

  const result = mergeStaticMeshes(group, { vertexColors: true });
  assert.equal(result.removed, 3, 'only the three opaque room meshes merge');
  assert.equal(group.children.length, 3, 'merged mesh, glass and dynamic group');
  const merged = group.children.find((o) => o.isMesh && o !== glass);
  assert.ok(merged, 'a merged mesh was added');
  assert.ok(merged.material.vertexColors);
  assert.ok(merged.geometry.getAttribute('color'));
  assert.ok(group.children.includes(glass), 'transparent glass is preserved');
  assert.ok(group.children.includes(dynamic), 'animated group is preserved');
  assert.equal(dynamic.children.length, 1, 'dynamic child was not merged');
});

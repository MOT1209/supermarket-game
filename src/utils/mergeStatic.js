import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Static city art is authored as many small meshes sharing a handful of
// materials. Rendering each one costs a draw call (and another one in the
// shadow pass), even though they never move. These helpers bake the meshes'
// local transforms and merge them, keeping shared materials and textures
// intact. With `vertexColors`, untextured meshes are merged across materials
// by their finish (roughness/metalness/emissive), and each vertex carries its
// original material colour. Call only on models that are entirely static;
// skinned, morph-animated, instanced, tagged, and animated meshes are skipped.

const TEXTURE_KEYS = [
  'map',
  'alphaMap',
  'aoMap',
  'bumpMap',
  'displacementMap',
  'emissiveMap',
  'envMap',
  'lightMap',
  'metalnessMap',
  'normalMap',
  'roughnessMap'
];

const vertexMaterialCache = new Map();

function hasTexture(mat) {
  return TEXTURE_KEYS.some((key) => mat[key]);
}

function mergeableGeometry(mesh, vertexColors) {
  if (!mesh.geometry || mesh.isSkinnedMesh || mesh.isInstancedMesh) return null;
  if (mesh.morphTargetInfluences?.length) return null;
  if (Array.isArray(mesh.material)) return null;
  const mat = mesh.material;
  if (!mat || mat.transparent || mat.alphaTest > 0 || mat.opacity < 0.999) return null;
  if (vertexColors && hasTexture(mat)) return null;
  if (mat.vertexColors && !mesh.geometry.getAttribute('color')) return null;
  if (mat.map && !mesh.geometry.getAttribute('uv')) return null;

  let geo = mesh.geometry.clone();
  if (geo.index) geo = geo.toNonIndexed();
  for (const name of Object.keys(geo.attributes)) {
    if (name === 'position' || name === 'normal') continue;
    if (name === 'color' && (vertexColors || mat.vertexColors)) continue;
    if (!vertexColors && name === 'uv') continue;
    geo.deleteAttribute(name);
  }
  if (!geo.getAttribute('normal')) geo.computeVertexNormals();
  return geo;
}

function finishKey(mat) {
  const standard = mat.isMeshStandardMaterial || mat.isMeshPhysicalMaterial;
  return [
    mat.isMeshBasicMaterial ? 'basic' : 'standard',
    mat.side,
    mat.flatShading ? 1 : 0,
    mat.toneMapped === false ? 0 : 1,
    standard ? Math.round((mat.roughness ?? 0.8) * 4) / 4 : '',
    standard ? Math.round((mat.metalness ?? 0) * 4) / 4 : '',
    mat.emissive ? mat.emissive.getHexString() : '',
    standard ? Math.round((mat.emissiveIntensity ?? 1) * 20) / 20 : ''
  ].join('|');
}

function vertexMaterial(key, mat) {
  let material = vertexMaterialCache.get(key);
  if (material) return material;
  if (mat.isMeshBasicMaterial) {
    material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: mat.side,
      toneMapped: mat.toneMapped
    });
  } else {
    material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      side: mat.side,
      roughness: Math.round((mat.roughness ?? 0.8) * 4) / 4,
      metalness: Math.round((mat.metalness ?? 0) * 4) / 4,
      emissive: mat.emissive ? mat.emissive.clone() : 0x000000,
      emissiveIntensity: mat.emissiveIntensity ?? 1,
      flatShading: !!mat.flatShading,
      toneMapped: mat.toneMapped
    });
  }
  material.userData.shared = true;
  vertexMaterialCache.set(key, material);
  return material;
}

function applyVertexColor(geo, mat) {
  const position = geo.getAttribute('position');
  const source = mat.vertexColors ? geo.getAttribute('color') : null;
  const colors = new Float32Array(position.count * 3);
  const base = mat.color || { r: 1, g: 1, b: 1 };
  for (let i = 0; i < position.count; i++) {
    colors[i * 3] = base.r * (source ? source.getX(i) : 1);
    colors[i * 3 + 1] = base.g * (source ? source.getY(i) : 1);
    colors[i * 3 + 2] = base.b * (source ? source.getZ(i) : 1);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

function collect(root, direct, exclude) {
  const meshes = [];
  const visit = (obj) => {
    if (obj !== root && (exclude?.has(obj) || obj.userData?.interact || obj.userData?.dynamic))
      return;
    if (obj.isMesh) {
      meshes.push(obj);
      return;
    }
    if (direct) return;
    for (const child of obj.children) visit(child);
  };
  for (const child of root.children) visit(child);
  return meshes;
}

export function mergeStaticMeshes(
  root,
  { direct = false, exclude = null, vertexColors = false } = {}
) {
  if (!root) return { merged: 0, removed: 0 };
  root.updateWorldMatrix(true, true);
  const rootInverse = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map();
  const meshes = collect(root, direct, exclude);

  for (const mesh of meshes) {
    const geo = mergeableGeometry(mesh, vertexColors);
    if (!geo) continue;
    const mat = mesh.material;
    const relative = new THREE.Matrix4().copy(rootInverse).multiply(mesh.matrixWorld);
    geo.applyMatrix4(relative);
    if (vertexColors) applyVertexColor(geo, mat);
    const finish = vertexColors ? finishKey(mat) : null;
    const attrs = Object.keys(geo.attributes).sort().join(',');
    const key = vertexColors
      ? [
          finish,
          attrs,
          mesh.castShadow ? 1 : 0,
          mesh.receiveShadow ? 1 : 0,
          mesh.renderOrder
        ].join('|')
      : [
          mat.uuid,
          attrs,
          mesh.castShadow ? 1 : 0,
          mesh.receiveShadow ? 1 : 0,
          mesh.renderOrder
        ].join('|');
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        material: vertexColors ? vertexMaterial(finish, mat) : mat,
        geos: [],
        castShadow: mesh.castShadow,
        receiveShadow: mesh.receiveShadow,
        renderOrder: mesh.renderOrder,
        meshes: []
      };
      buckets.set(key, bucket);
    }
    bucket.geos.push(geo);
    bucket.meshes.push(mesh);
  }

  let merged = 0;
  let removed = 0;
  for (const bucket of buckets.values()) {
    if (bucket.geos.length < 2) continue;
    const geometry = mergeGeometries(bucket.geos, false);
    if (!geometry) continue;
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, bucket.material);
    mesh.castShadow = bucket.castShadow;
    mesh.receiveShadow = bucket.receiveShadow;
    mesh.renderOrder = bucket.renderOrder;
    mesh.name = `merged-${bucket.material.name || bucket.material.type}`;
    for (const old of bucket.meshes) {
      old.parent?.remove(old);
      removed++;
    }
    root.add(mesh);
    merged++;
  }
  return { merged, removed };
}

import * as THREE from 'three';
import { rand } from '../utils/math.js';
import { changeRep } from './Reputation.js';
import { t } from '../i18n/i18n.js';

// Wet-floor spills: appear at random, slowly hurt reputation until mopped (E).
const SPILL_RATE = 1 / 100;     // chance per second
const MAX_SPILLS = 2;
const DRAIN_EVERY = 25;         // seconds per -1 reputation, per spill

const puddleGeo = new THREE.CircleGeometry(0.75, 20);
const puddleMat = new THREE.MeshStandardMaterial({
  color: 0x5fb8e8, transparent: true, opacity: 0.55, roughness: 0.05, metalness: 0.2
});
const coneGeo = new THREE.ConeGeometry(0.16, 0.5, 4);
const coneMat = new THREE.MeshStandardMaterial({ color: 0xffd02b, roughness: 0.6 });

function freeSpot(game) {
  for (let i = 0; i < 30; i++) {
    const x = rand(-9, 9), z = rand(-9, 9);
    if (!game.world.collides(x, z) && !game.world.collides(x + 0.6, z) && !game.world.collides(x - 0.6, z)) return [x, z];
  }
  return null;
}

export function spawnSpill(game) {
  const spot = freeSpot(game);
  if (!spot) return null;
  const g = new THREE.Group();
  const puddle = new THREE.Mesh(puddleGeo, puddleMat);
  puddle.rotation.x = -Math.PI / 2;
  puddle.rotation.z = rand(0, Math.PI * 2); // vary the shape; also keeps aim rays off the fan's exact edges
  puddle.position.y = 0.015;
  puddle.scale.set(rand(0.8, 1.2), rand(0.7, 1.1), 1);
  const cone = new THREE.Mesh(coneGeo, coneMat);
  cone.position.set(0.55, 0.25, 0.3);
  cone.castShadow = true;
  g.add(puddle, cone);
  g.position.set(spot[0], 0, spot[1]);
  game.scene.add(g);
  game.world.tagInteract(g, 'spill', 'prompt.spill');
  const spill = { group: g, drain: 0 };
  game.runtime.spills.push(spill);
  game.audio.play('splash');
  game.ui.toast(t('toast.spill'));
  return spill;
}

export function cleanSpill(game, group) {
  const spill = game.runtime.spills.find(s => s.group === group);
  if (!spill) return;
  removeSpill(game, spill);
  game.runtime.stats.spillsCleaned++;
  changeRep(game, 1);
  game.audio.play('mop');
  game.ui.toast(t('toast.spillCleaned'));
}

function removeSpill(game, spill) {
  game.scene.remove(spill.group);
  game.world.interactables = game.world.interactables.filter(o => o !== spill.group);
  game.runtime.spills = game.runtime.spills.filter(s => s !== spill);
}

export function clearSpills(game) {
  game.runtime.spills.slice().forEach(s => removeSpill(game, s));
}

export function updateEvents(game, dt) {
  const spills = game.runtime.spills;
  if (spills.length < MAX_SPILLS && Math.random() < dt * SPILL_RATE) spawnSpill(game);
  for (const s of spills) {
    s.drain += dt;
    if (s.drain >= DRAIN_EVERY) { s.drain = 0; changeRep(game, -1); }
  }
}

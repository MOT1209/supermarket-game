import * as THREE from 'three';
import { MAX_CUSTOMERS, sellPrice } from '../data/products.js';
import { pick, rand, rounded } from '../utils/math.js';
import { emojiTexture } from '../utils/textures.js';
import { makeCustomerModel, animateCustomer } from './CustomerModel.js';
import { refreshShelfVisual } from '../world/ShelfFactory.js';
import { changeRep } from '../systems/Reputation.js';
import { createBox } from '../systems/DeliverySystem.js';
import { t } from '../i18n/i18n.js';

export const PATIENCE_SECONDS = 40;
const THIEF_CHANCE = 0.07;
const EXIT_Z = 12.6; // past the doorway

// Patience bar: a shared dark background sprite plus a per-customer fill sprite.
const barBgMat = new THREE.SpriteMaterial({ color: 0x111111, transparent: true, opacity: 0.7, depthTest: false });
barBgMat.userData.shared = true;

function makePatienceBar() {
  const bar = new THREE.Group();
  bar.position.y = 2.22;
  const bg = new THREE.Sprite(barBgMat);
  bg.scale.set(0.84, 0.11, 1);
  const fill = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x4fc46a, depthTest: false }));
  fill.center.set(0, 0.5);
  fill.position.x = -0.4;
  fill.scale.set(0.8, 0.07, 1);
  bg.renderOrder = 1; fill.renderOrder = 2;
  bar.add(bg, fill);
  bar.visible = false;
  bar.userData.fill = fill;
  return bar;
}

function updatePatienceBar(c) {
  const ratio = Math.max(0, c.patience / PATIENCE_SECONDS);
  const fill = c.bar.userData.fill;
  fill.scale.x = 0.8 * ratio;
  fill.material.color.setHex(ratio > 0.5 ? 0x4fc46a : ratio > 0.25 ? 0xf0b429 : 0xe0483a);
}

// Emoji textures are cached and shared; customers only own their sprite material.
const emojiCache = {};
const emojiTex = e => emojiCache[e] || (emojiCache[e] = emojiTexture(e));

function makeEmoji() {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: emojiTex('😊'), transparent: true, depthTest: false
  }));
  s.scale.set(0.9, 0.9, 1);
  s.position.y = 2.5;
  s.visible = false;
  return s;
}

// Frees per-customer GPU data. Shared materials/textures (customer body,
// emoji cache) are left alone.
function disposeGroup(group) {
  group.traverse(o => {
    if (o.geometry && !o.isSprite) o.geometry.dispose();
    if (o.isSprite && !o.material.userData.shared) o.material.dispose();
  });
}

function removeCustomer(game, c) {
  game.scene.remove(c.group);
  disposeGroup(c.group);
  game.world.interactables = game.world.interactables.filter(o => o !== c.group);
}

// Spots beside the register where returned items are boxed up when shelves are full.
const RETURN_SPOTS = [[4.6, 9.6], [3.6, 9.6], [4.6, 10.6], [3.6, 10.6], [2.6, 9.6], [2.6, 10.6]];

function returnSpot(game) {
  const taken = game.runtime.boxes.map(b => b.group.position);
  const free = RETURN_SPOTS.find(([x, z]) =>
    !game.world.collides(x, z) && !taken.some(p => Math.hypot(p.x - x, p.z - z) < 0.8));
  return free || RETURN_SPOTS[0];
}

// Put a walked-out customer's items back on matching shelves where there is room;
// anything that doesn't fit goes into a returns box by the register, so no stock is lost.
function restockBasket(game, c) {
  const leftover = {};
  for (const pid of c.basket) {
    const sh = game.runtime.shelves.find(s => s.productId === pid && s.stock < s.capacity);
    if (!sh) { leftover[pid] = (leftover[pid] || 0) + 1; continue; }
    sh.stock++;
    refreshShelfVisual(sh.spot, sh.group, sh, game);
  }
  for (const pid in leftover) {
    const [x, z] = returnSpot(game);
    createBox(game, pid, leftover[pid], new THREE.Vector3(x, 0, z));
  }
  c.basket = [];
  game.syncShelfData();
}

export function showEmoji(c, emoji, sec = 2.2) {
  c.emoji.material.map = emojiTex(emoji);
  c.emoji.material.needsUpdate = true;
  c.emoji.visible = true;
  c.emojiTimer = sec;
}

export function spawnCustomer(game) {
  if (game.runtime.customers.length >= MAX_CUSTOMERS) return;
  const model = makeCustomerModel();
  const g = model.root;
  const emoji = makeEmoji();
  g.add(emoji);
  const bar = makePatienceBar();
  g.add(bar);
  g.position.set(rand(-1, 1), 0, 16);
  g.scale.setScalar(rand(0.92, 1.08));
  game.scene.add(g);
  game.runtime.customers.push({
    group: g, rig: model.rig,
    armL: model.armL, armR: model.armR, legL: model.legL, legR: model.legR,
    emoji, bar, state: 'enter', timer: 0, basket: [], queueIndex: -1,
    emojiTimer: 0, visits: 0, moving: false, walkPhase: rand(0, 6),
    patience: PATIENCE_SECONDS,
    thief: game.state.day >= 2 && Math.random() < THIEF_CHANCE,
    escaped: false
  });
}

function moveToward(c, tx, tz, speed, dt) {
  const g = c.group;
  const dx = tx - g.position.x, dz = tz - g.position.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.15) { c.moving = false; return true; }
  const step = Math.min(d, speed * dt);
  g.position.x += dx / d * step;
  g.position.z += dz / d * step;
  g.rotation.y = Math.atan2(dx, dz);
  c.moving = true;
  return false;
}

export const basketTotal = (game, c) => rounded(c.basket.reduce((sum, pid) => sum + sellPrice(pid, game.state), 0));

export function clearCustomers(game) {
  for (const c of game.runtime.customers) removeCustomer(game, c);
  game.runtime.customers = [];
}

let queueSeq = 0;

// Queue order follows the moment each customer joined the line.
export function reindexQueue(game) {
  game.runtime.customers
    .filter(c => c.state === 'queue' || c.state === 'wait')
    .sort((a, b) => a.queueSeq - b.queueSeq)
    .forEach((c, n) => { c.queueIndex = n; });
}

function joinQueue(game, c) {
  c.state = 'queue';
  c.timer = 0;
  c.queueSeq = ++queueSeq;
  c.patience = PATIENCE_SECONDS;
  c.bar.visible = true;
  updatePatienceBar(c);
  reindexQueue(game);
}

export function leaveQueue(c) { c.bar.visible = false; }

// Waited too long: walks out, items go back on the shelves.
function giveUp(game, c) {
  leaveQueue(c);
  restockBasket(game, c);
  showEmoji(c, '😡', 3);
  c.state = 'angry';
  game.runtime.stats.angry++;
  changeRep(game, -4);
  game.audio.play('error');
  game.ui.toast(t('toast.gaveUp'));
  reindexQueue(game);
}

function startFleeing(game, c) {
  c.state = 'flee';
  showEmoji(c, '🏃', 99);
  c.group.userData.interact = { type: 'thief', prompt: 'prompt.thief' };
  game.world.interactables.push(c.group);
  game.audio.play('alarm');
  game.ui.toast(t('toast.thief'));
}

export function catchThief(game, c) {
  game.world.interactables = game.world.interactables.filter(o => o !== c.group);
  delete c.group.userData.interact;
  const total = basketTotal(game, c);
  game.state.cash = rounded(game.state.cash + total);
  game.runtime.stats.revenue += total;
  game.runtime.stats.caught++;
  changeRep(game, 2);
  showEmoji(c, '😳', 3);
  c.state = 'angry';
  game.audio.play('success');
  game.ui.toast(t('toast.caught', { amount: total.toFixed(2) }));
  game.ui.updateHUD();
  game.save();
}

function thiefEscaped(game, c) {
  game.world.interactables = game.world.interactables.filter(o => o !== c.group);
  delete c.group.userData.interact;
  c.escaped = true;
  const total = basketTotal(game, c);
  game.runtime.stats.stolen = rounded(game.runtime.stats.stolen + total);
  changeRep(game, -2);
  game.audio.play('error');
  game.ui.toast(t('toast.escaped', { amount: total.toFixed(2) }));
}

export function waitingCustomer(game) {
  const w = game.runtime.customers.filter(c =>
    (c.state === 'wait' || c.state === 'queue') && c.queueIndex === 0);
  return w.length ? w[0] : null;
}

export function doAutoCheckout(game, c) {
  const total = basketTotal(game, c);
  game.state.cash = rounded(game.state.cash + total);
  game.state.lifetimeRevenue += total;
  game.runtime.stats.revenue += total;
  game.runtime.stats.happy++;
  changeRep(game, 1);
  showEmoji(c, '😊', 2);
  leaveQueue(c);
  c.state = 'happy';
  reindexQueue(game);
  game.audio.play('success');
  game.ui.updateHUD();
  game.save();
}

export function updateCustomers(game, dt) {
  const { runtime, state } = game;
  for (let i = runtime.customers.length - 1; i >= 0; i--) {
    const c = runtime.customers[i];
    c.moving = false;
    if (c.emojiTimer > 0) {
      c.emojiTimer -= dt;
      if (c.emojiTimer <= 0) c.emoji.visible = false;
    }

    if (c.state === 'enter') {
      if (moveToward(c, pick([-4, -2, 0, 2, 4]), 7, 1.9, dt)) {
        c.state = 'browse'; c.timer = 0;
      }
    } else if (c.state === 'browse') {
      c.timer -= dt;
      if (c.timer <= 0) {
        const available = runtime.shelves.filter(s => s.stock > 0);
        if (available.length === 0 && c.basket.length > 0 && c.thief) {
          startFleeing(game, c);
        } else if (available.length === 0 && c.basket.length > 0) {
          // Shelves ran out mid-shop: pay for what's already in the basket.
          showEmoji(c, '😕', 2.5);
          joinQueue(game, c);
        } else if (available.length === 0) {
          showEmoji(c, '❓', 2.5);
          runtime.stats.angry++;
          changeRep(game, -1); // empty shelves sting, but shouldn't crash reputation on their own
          c.state = 'angry';
          game.audio.play('error');
        } else if (c.thief && c.visits >= 2) {
          startFleeing(game, c);
        } else if (c.visits >= 3) {
          joinQueue(game, c);
          if (basketTotal(game, c) > 15) showEmoji(c, '😠', 3);
        } else {
          const sh = pick(available);
          const [sx, sz] = game.spot(sh.spot);
          c.browseTarget = [sx, sz + 1.3, sh];
          c.state = 'toShelf';
        }
      }
    } else if (c.state === 'toShelf') {
      const target = c.browseTarget;
      if (moveToward(c, target[0], target[1], 1.9, dt)) {
        const sh = runtime.shelves.find(s => s === target[2]);
        if (sh && sh.stock > 0) {
          sh.stock--;
          refreshShelfVisual(sh.spot, sh.group, sh, game);
          game.syncShelfData();
          c.basket.push(sh.productId);
          game.audio.play('scan');
          c.visits++;
        }
        c.state = 'browse'; c.timer = rand(0.8, 1.6);
      }
    } else if (c.state === 'flee') {
      if (!c.escaped && c.group.position.z > EXIT_Z) thiefEscaped(game, c);
      if (moveToward(c, 0, 16, 2.5, dt)) {
        removeCustomer(game, c);
        runtime.customers.splice(i, 1);
        continue;
      }
    } else if (c.state === 'queue') {
      c.patience -= dt;
      updatePatienceBar(c);
      if (c.patience <= 0) { giveUp(game, c); animateCustomer(c, dt); continue; }
      if (moveToward(c, 7, 6.2 - c.queueIndex * 1.1, 1.8, dt)) {
        c.state = 'wait'; c.timer = 0;
      }
    } else if (c.state === 'wait') {
      c.patience -= dt;
      updatePatienceBar(c);
      if (c.patience <= 0) { giveUp(game, c); animateCustomer(c, dt); continue; }
      // Step forward when someone ahead leaves the line.
      if (!moveToward(c, 7, 6.2 - c.queueIndex * 1.1, 1.8, dt)) c.state = 'queue';
      else if (state.staff.cashier && !runtime.checkoutCustomer && c.queueIndex === 0) {
        c.timer += dt;
        if (c.timer > 1.4) doAutoCheckout(game, c);
      }
    } else if (c.state === 'happy' || c.state === 'angry') {
      if (moveToward(c, rand(-1, 1), 16, 2.6, dt)) {
        removeCustomer(game, c);
        runtime.customers.splice(i, 1);
        reindexQueue(game);
      }
    }
    animateCustomer(c, dt);
  }
}

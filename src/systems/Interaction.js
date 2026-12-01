import * as THREE from 'three';
import { PRODUCTS, RECYCLE_BONUS } from '../data/products.js';
import { rounded } from '../utils/math.js';
import { shelfPrompt, refreshShelfVisual } from '../world/ShelfFactory.js';
import { convertToTrash, removeBox, updateBoxLabel } from './DeliverySystem.js';
import { waitingCustomer, catchThief } from '../entities/Customer.js';
import { t, productName } from '../i18n/i18n.js';
import { cleanSpill } from './Events.js';

const raycaster = new THREE.Raycaster();
const dir = new THREE.Vector3();

export function findInteract(game) {
  dir.set(0, 0, -1).applyQuaternion(game.camera.quaternion);
  raycaster.set(game.camera.position, dir);
  raycaster.camera = game.camera; // sprites (customer emoji / patience bar) need it to hit-test
  raycaster.far = 3.5;
  const hits = raycaster.intersectObjects(game.world.interactables, true);
  for (const h of hits) {
    let o = h.object;
    while (o && !o.userData.interact) o = o.parent;
    if (o) return o;
  }
  return null;
}

export function interact(game) {
  const o = findInteract(game);
  if (!o) return;
  const it = o.userData.interact;

  if (it.type === 'terminal') { game.ui.openTerminal(); return; }

  if (it.type === 'spill') { cleanSpill(game, o); return; }

  if (it.type === 'thief') {
    const c = game.runtime.customers.find(x => x.group === o);
    if (c && c.state === 'flee') catchThief(game, c);
    return;
  }

  if (it.type === 'register') {
    const c = waitingCustomer(game);
    if (c) game.checkout.open(c);
    else game.ui.toast(t('toast.noCustomer'));
    return;
  }

  if (it.type === 'dumpster') {
    const carried = game.runtime.carried;
    if (carried && carried.trash) {
      removeBox(game, carried);
      game.runtime.carried = null;
      game.state.cash = rounded(game.state.cash + RECYCLE_BONUS);
      game.runtime.stats.recycle += RECYCLE_BONUS;
      game.runtime.stats.recycled++;
      game.audio.play('coin');
      game.ui.toast(t('toast.recycled', { amount: RECYCLE_BONUS.toFixed(2) }));
      game.ui.updateHUD();
      game.save();
    } else {
      game.ui.toast(t('toast.bringTrash'));
    }
    return;
  }

  if (it.type === 'box') {
    if (game.runtime.carried) { game.ui.toast(t('toast.handsFull')); return; }
    const b = game.runtime.boxes.find(x => x.group === o);
    if (!b) return;
    game.runtime.carried = b;
    b.group.position.set(0, 0, 0);
    b.group.rotation.set(0, 0, 0);
    game.world.interactables = game.world.interactables.filter(x => x !== b.group);
    game.audio.play('pick');
    return;
  }

  if (it.type === 'shelf') {
    const sh = game.runtime.shelves.find(s => s.group === o);
    if (!sh) return;
    const carried = game.runtime.carried;
    if (carried && !carried.trash) {
      if (carried.productId !== sh.productId) {
        game.ui.toast(t('toast.wrongShelf'));
        return;
      }
      const add = Math.min(carried.qty, sh.capacity - sh.stock);
      if (add <= 0) { game.ui.toast(t('toast.shelfFull')); return; }
      sh.stock += add;
      carried.qty -= add;
      game.runtime.stats.stocked += add;
      refreshShelfVisual(sh.spot, sh.group, sh, game);
      game.syncShelfData();
      game.audio.play('place');
      // The carry line already says "take it to the dumpster", so the toast just confirms the stocking.
      game.ui.toast(t('toast.stocked', { n: add, name: productName(carried.productId) }));
      if (carried.qty <= 0) convertToTrash(game, carried);
      else updateBoxLabel(game, carried);
      game.save();
    } else if (carried && carried.trash) {
      game.ui.toast(t('toast.takeTrash'));
    } else {
      game.ui.toast(t('toast.shelfInfo', { name: productName(sh.productId), stock: sh.stock, cap: sh.capacity }));
    }
    updatePrompt(game, o);
  }
}

export function updatePrompt(game, o) {
  if (!o) {
    game.ui.setPrompt('');
    return;
  }
  let txt = t(o.userData.interact.prompt);
  if (o.userData.interact.type === 'shelf') {
    const sh = game.runtime.shelves.find(s => s.group === o);
    if (sh) txt = shelfPrompt(sh);
  } else if (o.userData.interact.type === 'box') {
    const b = game.runtime.boxes.find(x => x.group === o);
    if (b) txt = b.trash ? t('prompt.trashBox') : t('prompt.box', { name: productName(b.productId), qty: b.qty });
  }
  game.ui.setPrompt(`[E] ${txt}`);
}

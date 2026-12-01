import {
  PRODUCTS, LICENSES, BOX_COST_MULTIPLIER, SHELF_CAPACITY,
  maxSpots, MAX_LEVEL, WAGE_RESTOCKER, WAGE_CASHIER
} from '../data/products.js';
import { rand, rounded } from '../utils/math.js';
import { createShelfMesh } from '../world/ShelfFactory.js';
import { spawnOneBox } from './DeliverySystem.js';
import { t, productName } from '../i18n/i18n.js';

export function orderBox(game, pid) {
  const cost = rounded(game.state.prices[pid] * BOX_COST_MULTIPLIER);
  if (game.state.cash < cost) { game.ui.toast(t('toast.noCash')); game.audio.play('error'); return; }
  game.state.cash = rounded(game.state.cash - cost);
  game.runtime.stats.stockCost += cost;
  spawnOneBox(game, pid);
  game.audio.play('cash');
  game.ui.toast(t('toast.ordered', { name: productName(pid) }));
  game.ui.updateHUD();
  game.save();
}

export function buyLicense(game, id) {
  const l = LICENSES.find(x => x.id === id);
  if (!l || game.state.licenses.includes(id)) return;
  if (game.state.cash < l.cost) { game.ui.toast(t('toast.noCash')); return; }
  game.state.cash = rounded(game.state.cash - l.cost);
  game.state.licenses.push(id);
  let msg = t('toast.licenseUnlocked', { name: productName(l.product) });
  if (game.state.shelves.length < maxSpots(game.state.level)) {
    addShelf(game, l.product, PRODUCTS[l.product].cold);
  } else {
    msg += ' ' + t('toast.licenseNoRoom');
  }
  game.audio.play('success');
  game.ui.toast(msg);
  game.ui.updateHUD();
  game.save();
}

export function addShelf(game, pid, fridge) {
  if (game.state.shelves.length >= 12) return null;
  const shd = {
    productId: pid, stock: 0, capacity: SHELF_CAPACITY,
    spot: game.state.shelves.length, fridge
  };
  game.state.shelves.push({ ...shd });
  const group = createShelfMesh(shd, game);
  game.runtime.shelves.push({ ...shd, group });
  game.world.rebuildColliders();
  return shd;
}

export function buyFurniture(game, type) {
  const cost = type === 'shelf' ? 150 : 280;
  if (game.state.shelves.length >= maxSpots(game.state.level)) {
    game.ui.toast(t('toast.expandFirst')); return;
  }
  if (game.state.cash < cost) { game.ui.toast(t('toast.noCash')); return; }
  const sel = document.getElementById('newShelfProduct');
  const requested = sel ? sel.value : 'milk';
  const pid = PRODUCTS[requested] && (!PRODUCTS[requested].license || game.state.licenses.includes(PRODUCTS[requested].license))
    ? requested
    : Object.keys(PRODUCTS).find(k => !PRODUCTS[k].license || game.state.licenses.includes(PRODUCTS[k].license));
  game.state.cash = rounded(game.state.cash - cost);
  addShelf(game, pid, type === 'fridge');
  game.audio.play('cash');
  game.ui.toast(PRODUCTS[pid].cold && type !== 'fridge'
    ? t('toast.placedNeedsFridge', { name: productName(pid) })
    : t(type === 'shelf' ? 'toast.shelfPlaced' : 'toast.fridgePlaced'));
  game.ui.updateHUD();
  game.save();
}

export function expandStore(game) {
  if (game.state.level >= MAX_LEVEL) { game.ui.toast(t('toast.maxLevel')); return; }
  const cost = 400 * game.state.level;
  if (game.state.cash < cost) { game.ui.toast(t('toast.noCash')); return; }
  game.state.cash = rounded(game.state.cash - cost);
  game.state.level++;
  game.audio.play('success');
  game.ui.toast(t('toast.expanded', { level: game.state.level }));
  game.ui.updateHUD();
  game.save();
}

export function hire(game, role) {
  const wage = role === 'restocker' ? WAGE_RESTOCKER : WAGE_CASHIER;
  if (game.state.cash < wage) { game.ui.toast(t('toast.noCash')); return; }
  game.state.staff[role] = true;
  game.audio.play('success');
  game.ui.toast(t('toast.hired'));
  game.save();
}

export function setStoreName(game, name) {
  game.state.storeName = name;
  game.world.setStoreName(name);
  game.save();
  game.ui.toast(t('toast.signUpdated'));
}

export const SALE_CHANCE = 0.2;
export const SALE_DISCOUNT = 0.7;

// New wholesale prices each morning; sometimes the supplier runs a sale on everything.
export function fluctuatePrices(game) {
  game.state.saleDay = game.state.day > 1 && Math.random() < SALE_CHANCE;
  const factor = game.state.saleDay ? SALE_DISCOUNT : 1;
  for (const pid in PRODUCTS) {
    const old = game.state.prices[pid];
    const np = rounded(PRODUCTS[pid].price * rand(0.7, 1.3) * factor);
    game.state.prices[pid] = np;
    game.state.trends[pid] = np > old ? 1 : np < old ? -1 : 0;
  }
}

// Pays each hired role; anyone the store can't afford quits unpaid,
// so wages never push cash below zero.
export function payWages(game) {
  let paid = 0;
  const quit = [];
  for (const [role, wage] of [['restocker', WAGE_RESTOCKER], ['cashier', WAGE_CASHIER]]) {
    if (!game.state.staff[role]) continue;
    if (game.state.cash >= wage) {
      game.state.cash = rounded(game.state.cash - wage);
      paid += wage;
    } else {
      game.state.staff[role] = false;
      quit.push(role);
    }
  }
  return { paid, quit };
}

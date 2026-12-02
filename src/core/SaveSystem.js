import { DEFAULT_QUALITY, QUALITY } from './Quality.js';
import {
  PRODUCTS, STARTING_SHELVES, SAVE_KEY, SHELF_CAPACITY, MAX_LEVEL,
  SELL_MARKUP, MIN_MARKUP, MAX_MARKUP, freshStats
} from '../data/products.js';

export function defaultState() {
  const prices = {}, trends = {};
  for (const k in PRODUCTS) { prices[k] = PRODUCTS[k].price; trends[k] = 0; }
  const shelves = STARTING_SHELVES.map((pid, i) => ({
    // New games open with full shelves.
    productId: pid, stock: SHELF_CAPACITY, capacity: SHELF_CAPACITY, spot: i, fridge: PRODUCTS[pid].cold
  }));
  return {
    version: 2,
    cash: 500,
    day: 1,
    level: 1,
    storeName: 'FRESH MART',
    licenses: [],
    prices,
    trends,
    shelves,
    staff: { restocker: false, cashier: false },
    sensitivity: 0.0008,
    quality: DEFAULT_QUALITY,
    showFps: false,
    showMinimap: true,
    lang: null,          // null = follow the browser language
    musicVol: 0.35,
    sfxVol: 0.8,
    reputation: 50,      // 0-100, drives how many shoppers come in
    markup: SELL_MARKUP,
    dayStats: freshStats(),
    objectives: null,    // generated at the start of each day
    saleDay: false,
    tipStaffShown: false, // one-time "hire staff" hint
    clock: 0,
    lifetimeRevenue: 0,
    boxes: null // null = today's delivery not spawned yet; array = saved boxes
  };
}

// Accepts older saves (v1 had the same shape, minus the version field).
function migrate(data) {
  const base = defaultState();
  if (!data || !Array.isArray(data.shelves)) return null;
  const migrated = { ...base, ...data, version: 2 };
  migrated.prices = { ...base.prices, ...(data.prices || {}) };
  migrated.trends = { ...base.trends, ...(data.trends || {}) };
  migrated.staff = { ...base.staff, ...(data.staff || {}) };
  migrated.shelves = data.shelves.map((s, i) => ({
    productId: PRODUCTS[s.productId] ? s.productId : STARTING_SHELVES[0],
    stock: Number.isFinite(s.stock) ? s.stock : 0,
    capacity: Number.isFinite(s.capacity) ? s.capacity : SHELF_CAPACITY,
    spot: Number.isFinite(s.spot) ? s.spot : i,
    fridge: !!s.fridge
  }));
  // Saves from before the cap may have paid for useless levels; clamp them.
  if (!QUALITY[migrated.quality]) migrated.quality = DEFAULT_QUALITY;
  migrated.dayStats = { ...freshStats(), ...(data.dayStats || {}) };
  migrated.reputation = Math.min(100, Math.max(0, Number(migrated.reputation) || 0));
  migrated.markup = Math.min(MAX_MARKUP, Math.max(MIN_MARKUP, Number(migrated.markup) || SELL_MARKUP));
  if (!Array.isArray(migrated.objectives)) migrated.objectives = null;
  migrated.level = Math.min(Math.max(1, Number(migrated.level) || 1), MAX_LEVEL);
  migrated.boxes = Array.isArray(data.boxes)
    ? data.boxes.filter(b => b && PRODUCTS[b.productId] && Number.isFinite(b.x) && Number.isFinite(b.z))
    : null;
  return migrated;
}

export function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    return migrate(JSON.parse(raw));
  } catch (e) {
    console.warn('Save load failed, starting fresh:', e);
    return null;
  }
}

let lastSaved = null;

export function saveGame(state) {
  try {
    const json = JSON.stringify(state);
    if (json === lastSaved) return true; // nothing changed: skip the disk write
    localStorage.setItem(SAVE_KEY, json);
    lastSaved = json;
    return true;
  } catch (e) {
    console.warn('Save failed:', e);
    return false;
  }
}

export function deleteSave() {
  lastSaved = null;
  try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ }
}

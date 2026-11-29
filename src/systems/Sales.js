import { PRODUCTS } from '../data/products.js';
import { rounded } from '../utils/math.js';
import { currentSellPrice } from './Pricing.js';

// Orders are priced as six units even though a delivered box holds 4–8, so the
// suggestion uses six as the planning unit.
export const BOX_UNITS = 6;
export const SALES_WINDOW = 7;
export const TARGET_COVER_DAYS = 1.5;

const whole = (value) => Math.max(0, Math.floor(Number(value) || 0));
const cash = (value) => Math.max(0, Number(value) || 0);
const blank = () => ({ units: 0, revenue: 0, todayUnits: 0, todayRevenue: 0, avgUnits: 0 });

// A compact, validated copy safe to put in a day record.
export function snapshotSales(sales) {
  const out = {};
  if (!sales || typeof sales !== 'object') return out;
  for (const pid of Object.keys(PRODUCTS)) {
    const row = sales[pid];
    if (!row || typeof row !== 'object') continue;
    const units = whole(row.units);
    const revenue = rounded(cash(row.revenue));
    if (units > 0 || revenue > 0) out[pid] = { units, revenue };
  }
  return out;
}

// Called only after a successful checkout, so walkouts and cancelled payments
// never reach the ledger. Tips stay in stats.tips, not in product revenue.
export function recordBasketSale(game, basket = []) {
  const stats = game?.runtime?.stats;
  if (!stats) return {};
  if (!stats.sales || typeof stats.sales !== 'object') stats.sales = {};
  for (const pid of basket) {
    if (!PRODUCTS[pid]) continue;
    const row = stats.sales[pid] || (stats.sales[pid] = { units: 0, revenue: 0 });
    row.units = whole(row.units) + 1;
    row.revenue = rounded(cash(row.revenue) + currentSellPrice(game, pid));
  }
  return stats.sales;
}

// The last `window` calendar days, including today when runtime stats are
// supplied. Old saves without a sales map contribute zeroes, not errors.
export function buildSalesReport(state, stats = null, window = SALES_WINDOW) {
  const size = Math.max(1, Math.floor(Number(window) || SALES_WINDOW));
  const history = Array.isArray(state?.history) ? state.history : [];
  const closed = stats ? history.slice(-(size - 1)) : history.slice(-size);
  const products = {};
  for (const pid of Object.keys(PRODUCTS)) products[pid] = blank();

  for (const row of closed) {
    const sales = snapshotSales(row?.sales);
    for (const pid in sales) {
      products[pid].units += sales[pid].units;
      products[pid].revenue = rounded(products[pid].revenue + sales[pid].revenue);
    }
  }

  if (stats) {
    const today = snapshotSales(stats.sales);
    for (const pid in today) {
      products[pid].units += today[pid].units;
      products[pid].revenue = rounded(products[pid].revenue + today[pid].revenue);
      products[pid].todayUnits = today[pid].units;
      products[pid].todayRevenue = today[pid].revenue;
    }
  }

  const days = closed.length + (stats ? 1 : 0);
  for (const pid of Object.keys(products)) {
    products[pid].avgUnits = days ? products[pid].units / days : 0;
  }
  return { days, window: size, products };
}

// Cover the next day and a half of demand, capped by the shelf space the
// player actually has. The result is a planning hint, not an automatic order.
export function orderSuggestion(state, pid, report) {
  const entry = report?.products?.[pid] || blank();
  const shelves = Array.isArray(state?.shelves)
    ? state.shelves.filter((shelf) => shelf.productId === pid)
    : [];
  const stock = shelves.reduce((sum, shelf) => sum + whole(shelf.stock), 0);
  const capacity = shelves.reduce((sum, shelf) => sum + whole(shelf.capacity), 0);
  const dailyUnits = Math.max(0, Number(entry.avgUnits) || 0);
  const targetUnits = Math.min(capacity, Math.ceil(dailyUnits * TARGET_COVER_DAYS));
  const missing = Math.max(0, targetUnits - stock);
  const boxes = capacity > 0 ? Math.ceil(missing / BOX_UNITS) : 0;
  return { stock, capacity, dailyUnits, targetUnits, missing, boxes };
}

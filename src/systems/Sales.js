import { PRODUCTS } from '../data/products.js';
import { rounded } from '../utils/math.js';
import { currentSellPrice } from './Pricing.js';

// Orders are priced as six units even though a delivered box holds 4–8, so the
// suggestion uses six as the planning unit.
export const BOX_UNITS = 6;
export const SALES_WINDOW = 7;
export const TARGET_COVER_DAYS = 1.5;

// Non-negative, finite and bounded: live sales and hand-edited saves go through
// the same sanitizer.
const units = (value) => {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) ? Math.min(1e9, Math.max(0, n)) : 0;
};
const cash = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(1e15, Math.max(0, n)) : 0;
};
const blank = () => ({ units: 0, revenue: 0, todayUnits: 0, todayRevenue: 0, avgUnits: 0 });

// A compact, validated copy safe to put in a day record or read from a save.
// Unknown products and empty rows are dropped.
export function snapshotSales(sales) {
  const out = {};
  if (!sales || typeof sales !== 'object') return out;
  for (const pid of Object.keys(PRODUCTS)) {
    const row = sales[pid];
    if (!row || typeof row !== 'object') continue;
    const sold = units(row.units);
    const earned = rounded(cash(row.revenue));
    if (sold > 0 || earned > 0) out[pid] = { units: sold, revenue: earned };
  }
  return out;
}

// Called only after a successful checkout or completed online order, so
// walkouts and cancelled payments never reach the ledger. Tips and order
// bonuses stay in stats, not in product revenue.
export function recordBasketSale(game, basket = []) {
  const stats = game?.runtime?.stats;
  if (!stats) return {};
  if (!stats.sales || typeof stats.sales !== 'object') stats.sales = {};
  for (const pid of basket) {
    if (!PRODUCTS[pid]) continue;
    const row = stats.sales[pid] || (stats.sales[pid] = { units: 0, revenue: 0 });
    row.units = units(row.units) + 1;
    row.revenue = rounded(cash(row.revenue) + currentSellPrice(game, pid));
  }
  return stats.sales;
}

// The last `window` calendar days, including today, summed per product. Older
// saves without a sales map contribute zeroes, not errors.
export function buildSalesReport(state, stats = {}, window = SALES_WINDOW) {
  const size = Math.max(1, Math.floor(Number(window) || SALES_WINDOW));
  const history = Array.isArray(state?.history) ? state.history : [];
  const closed = history.slice(-(size - 1));
  const today = snapshotSales(stats?.sales);
  const days = closed.length + 1;

  const products = {};
  for (const pid of Object.keys(PRODUCTS)) products[pid] = blank();

  const merge = (sales, isToday) => {
    for (const pid in sales) {
      const row = products[pid];
      row.units += sales[pid].units;
      row.revenue = rounded(row.revenue + sales[pid].revenue);
      if (isToday) {
        row.todayUnits = sales[pid].units;
        row.todayRevenue = sales[pid].revenue;
      }
    }
  };
  for (const row of closed) merge(snapshotSales(row?.sales), false);
  merge(today, true);

  for (const pid of Object.keys(products)) {
    products[pid].avgUnits = products[pid].units / days;
  }
  return { days, products };
}

// Cover the next day and a half of demand, capped by the shelf space the
// player actually has. The result is a planning hint, not an automatic order.
export function orderSuggestion(state, pid, report) {
  const average = cash(report?.products?.[pid]?.avgUnits);
  const shelves = Array.isArray(state?.shelves)
    ? state.shelves.filter((shelf) => shelf.productId === pid)
    : [];
  const stock = shelves.reduce((sum, shelf) => sum + units(shelf.stock), 0);
  const capacity = shelves.reduce((sum, shelf) => sum + units(shelf.capacity), 0);
  const target = Math.min(capacity, Math.ceil(average * TARGET_COVER_DAYS));
  const boxes = capacity ? Math.ceil(Math.max(0, target - stock) / BOX_UNITS) : 0;
  return { stock, capacity, boxes };
}

import { DAY_SECONDS, PRODUCTS } from '../data/products.js';
import { rounded } from '../utils/math.js';
import { currentSellPrice } from './Pricing.js';

// Orders are priced as six units even though a delivered box holds 4–8, so the
// suggestion uses six as the planning unit.
export const BOX_UNITS = 6;
export const SALES_WINDOW = 7;
export const TARGET_COVER_DAYS = 1.5;

// A visitor who finds an empty shelf did not buy, but the demand was there.
// Half a unit keeps that signal useful without inventing full baskets.
export const MISSED_UNIT_WEIGHT = 0.5;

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
const blank = () => ({
  units: 0,
  revenue: 0,
  todayUnits: 0,
  todayRevenue: 0,
  avgUnits: 0,
  avgDemand: 0
});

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

// How much of the current day has been played, 0..1. An in-progress day is not
// a full day: counting it whole understates demand, and dividing by a tiny
// fraction in the first minutes would make the average explode.
export function dayFraction(state) {
  const clock = Number(state?.clock);
  if (!Number.isFinite(clock) || clock <= 0) return 0;
  return Math.min(1, clock / DAY_SECONDS);
}

// Missed-demand rows are counts of shoppers who found a product sold out.
export function snapshotMissed(missed) {
  const out = {};
  if (!missed || typeof missed !== 'object') return out;
  for (const pid of Object.keys(PRODUCTS)) {
    const n = units(missed[pid]);
    if (n > 0) out[pid] = n;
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

// Products that are on the floor but have no stock left. The old day-wide
// `emptyShelf` counter cannot say which product was missing.
export function stockoutProducts(shelves) {
  const totals = new Map();
  for (const shelf of Array.isArray(shelves) ? shelves : []) {
    const pid = shelf?.productId;
    if (!PRODUCTS[pid]) continue;
    totals.set(pid, (totals.get(pid) || 0) + units(shelf.stock));
  }
  const out = [];
  for (const [pid, stock] of totals) if (stock === 0) out.push(pid);
  return out;
}

// One visitor notices each sold-out product once per visit, even while they
// keep browsing. The customer owns the Set, so a later visit counts again.
export function noteMissedDemand(stats, productIds, customer) {
  if (!stats) return {};
  if (!stats.missed || typeof stats.missed !== 'object') stats.missed = {};
  let seen = customer?.missedSeen;
  if (customer && !seen) seen = customer.missedSeen = new Set();
  for (const pid of productIds || []) {
    if (!PRODUCTS[pid]) continue;
    if (seen && seen.has(pid)) continue;
    if (seen) seen.add(pid);
    stats.missed[pid] = units(stats.missed[pid]) + 1;
  }
  return stats.missed;
}

// The last `window` calendar days, including today, summed per product. Older
// saves without a sales map contribute zeroes, not errors.
export function buildSalesReport(state, stats = {}, window = SALES_WINDOW) {
  const size = Math.max(1, Math.floor(Number(window) || SALES_WINDOW));
  const history = Array.isArray(state?.history) ? state.history : [];
  const closed = history.slice(-(size - 1));
  const today = snapshotSales(stats?.sales);
  const missedToday = snapshotMissed(stats?.missed);
  const fraction = dayFraction(state);
  // Closed days count once; today counts only as far as it has been played.
  const days = closed.length + fraction;
  const scale = days > 0 ? 1 / days : 0;

  const products = {};
  for (const pid of Object.keys(PRODUCTS)) products[pid] = blank();

  const merge = (sales, missed, weight, isToday) => {
    for (const pid of Object.keys(products)) {
      const row = products[pid];
      const sale = sales[pid];
      const sold = sale ? sale.units : 0;
      const lost = (missed[pid] || 0) * MISSED_UNIT_WEIGHT;
      if (sale) {
        row.units += sold;
        row.revenue = rounded(row.revenue + sale.revenue);
        if (isToday) {
          row.todayUnits = sold;
          row.todayRevenue = sale.revenue;
        }
      }
      row.avgUnits += sold * weight;
      row.avgDemand += (sold + lost) * weight;
    }
  };
  for (const row of closed) merge(snapshotSales(row?.sales), snapshotMissed(row?.missed), 1, false);
  merge(today, missedToday, fraction, true);

  for (const pid of Object.keys(products)) {
    products[pid].avgUnits *= scale;
    products[pid].avgDemand *= scale;
  }
  return { days: closed.length + 1, products };
}

// Cover the next day and a half of demand, capped by the shelf space the
// player actually has. The result is a planning hint, not an automatic order.
export function orderSuggestion(state, pid, report) {
  const average = cash(report?.products?.[pid]?.avgDemand);
  const shelves = Array.isArray(state?.shelves)
    ? state.shelves.filter((shelf) => shelf.productId === pid)
    : [];
  const stock = shelves.reduce((sum, shelf) => sum + units(shelf.stock), 0);
  const capacity = shelves.reduce((sum, shelf) => sum + units(shelf.capacity), 0);
  const target = Math.min(capacity, Math.ceil(average * TARGET_COVER_DAYS));
  const boxes = capacity ? Math.ceil(Math.max(0, target - stock) / BOX_UNITS) : 0;
  return { stock, capacity, boxes };
}

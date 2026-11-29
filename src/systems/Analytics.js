import { DAY_SECONDS, RECYCLE_BONUS } from '../data/products.js';
import { rounded } from '../utils/math.js';
import { reviewAverage } from './Reviews.js';
import { snapshotMissed, snapshotSales } from './Sales.js';

const sum = (rows, key) => rows.reduce((n, r) => n + (Number(r?.[key]) || 0), 0);
const count = (value) => Math.min(1e9, Math.max(0, Math.floor(Number(value) || 0)));

// A completed day is persisted in state.history. During play we add a
// provisional row from runtime.stats so the dashboard reflects today so far.
export function dayRecord(state, stats, extra = {}) {
  return {
    day: state.day,
    revenue: rounded(stats.revenue || 0),
    tips: rounded(stats.tips || 0),
    stockCost: rounded(stats.stockCost || 0),
    recycle: rounded(stats.recycle || 0),
    happy: count(stats.happy),
    angry: count(stats.angry),
    walkouts: count(stats.walkouts),
    queueWalkouts: count(stats.queueWalkouts),
    emptyShelf: count(stats.emptyShelf),
    overpriced: count(stats.overpriced),
    sales: snapshotSales(stats.sales),
    missed: snapshotMissed(stats.missed),
    ...extra
  };
}

// A save written after closing holds the clock at the end of the day with its
// row already in history. Loading it must show that row, not append a copy.
export function dayAlreadyClosed(history, day, clock) {
  const last = Array.isArray(history) ? history[history.length - 1] : null;
  return !!(last && last.day === day && Number(clock) >= DAY_SECONDS);
}

export function buildAnalytics(state, stats = null, extra = {}) {
  const history = Array.isArray(state.history) ? state.history : [];
  const rows = stats ? [...history, dayRecord(state, stats, extra)] : [...history];

  const completed = history.filter((r) => Number.isFinite(r?.net));
  const best = rows
    .filter((r) => Number.isFinite(r?.net))
    .reduce((top, r) => (!top || r.net > top.net ? r : top), null);
  const reviewAverages = history.map((r) => reviewAverage(r));
  const reviewDays = reviewAverages.length;
  const avgStars = reviewDays
    ? Math.round((reviewAverages.reduce((sum, stars) => sum + stars, 0) / reviewDays) * 10) / 10
    : 0;

  return {
    days: rows.length,
    revenue: rounded(sum(rows, 'revenue')),
    tips: rounded(sum(rows, 'tips')),
    avgStars,
    reviewDays,
    stockCost: rounded(sum(rows, 'stockCost')),
    recycle: rounded(sum(rows, 'recycle')),
    happy: sum(rows, 'happy'),
    angry: sum(rows, 'angry'),
    recycled: Math.round(sum(rows, 'recycle') / RECYCLE_BONUS),
    avgNet: completed.length ? rounded(sum(completed, 'net') / completed.length) : 0,
    bestDay: best ? { day: best.day, net: best.net } : null,
    last7: rows.slice(-7),
    buildCost: rounded(sum(rows, 'buildCost'))
  };
}

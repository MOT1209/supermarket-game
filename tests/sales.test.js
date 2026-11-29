import test from 'node:test';
import assert from 'node:assert/strict';

import { defaultState, migrate } from '../src/core/SaveSystem.js';
import { buildSalesReport, orderSuggestion, recordBasketSale } from '../src/systems/Sales.js';

test('a checkout records units and item revenue per product', () => {
  const game = {
    state: { sellPrices: { milk: 3, bread: 2 } },
    runtime: { stats: { sales: {} } }
  };

  recordBasketSale(game, ['milk', 'milk', 'bread', 'not-a-product']);
  recordBasketSale(game, ['milk']);

  assert.deepEqual(game.runtime.stats.sales, {
    milk: { units: 3, revenue: 9 },
    bread: { units: 1, revenue: 2 }
  });
});

test('the sales report sums the recent window plus today', () => {
  const state = defaultState();
  state.history = [
    { day: 1, sales: { milk: { units: 2, revenue: 5 } } },
    { day: 2, sales: { milk: { units: 4, revenue: 10 } } },
    { day: 3, sales: { bread: { units: 2, revenue: 4 } } }
  ];
  const stats = { sales: { milk: { units: 1, revenue: 2.5 } } };

  const report = buildSalesReport(state, stats, 3);

  assert.equal(report.days, 3);
  assert.equal(report.products.milk.units, 5); // day 2 + today; day 1 is outside the window
  assert.equal(report.products.milk.revenue, 12.5);
  assert.equal(report.products.milk.todayUnits, 1);
  assert.equal(report.products.milk.todayRevenue, 2.5);
  assert.equal(report.products.milk.avgUnits, 5 / 3);
  assert.equal(report.products.bread.units, 2);
  assert.equal(report.products.bread.todayUnits, 0);
  assert.equal(report.products.apple.units, 0);
});

test('order suggestions cover recent demand within the available shelf space', () => {
  const state = { shelves: [{ productId: 'milk', stock: 4, capacity: 24 }] };
  const report = { products: { milk: { avgUnits: 6 } } };

  const first = orderSuggestion(state, 'milk', report);
  assert.deepEqual(first, {
    stock: 4,
    capacity: 24,
    dailyUnits: 6,
    targetUnits: 9,
    missing: 5,
    boxes: 1
  });

  state.shelves[0].stock = 0;
  state.shelves[0].capacity = 12;
  report.products.milk.avgUnits = 12;
  const capped = orderSuggestion(state, 'milk', report);
  assert.equal(capped.targetUnits, 12); // 1.5 days would be 18, capped by capacity
  assert.equal(capped.boxes, 2);

  state.shelves = [];
  const noShelf = orderSuggestion(state, 'milk', report);
  assert.equal(noShelf.capacity, 0);
  assert.equal(noShelf.boxes, 0);
});

test('migrate keeps valid product sales and defaults rows from older saves', () => {
  const state = defaultState();
  state.history = [
    {
      day: 1,
      revenue: 10,
      sales: {
        milk: { units: 2, revenue: 5 },
        bread: { units: -2, revenue: -3 },
        bogus: { units: 9, revenue: 9 }
      }
    },
    { day: 2, revenue: 12 }
  ];

  const migrated = migrate(state);

  assert.equal(migrated.version, 4);
  assert.deepEqual(migrated.history[0].sales, { milk: { units: 2, revenue: 5 } });
  assert.deepEqual(migrated.history[1].sales, {});
});

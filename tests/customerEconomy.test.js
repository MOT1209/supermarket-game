import test from 'node:test';
import assert from 'node:assert/strict';

import { CUSTOMER_TYPES, pickCustomerType } from '../src/data/customers.js';
import { defaultState } from '../src/core/SaveSystem.js';
import {
  marketPrice,
  priceAccepted,
  overpricedProducts,
  addPriceRejections
} from '../src/systems/Pricing.js';
import { affordableShelves, saleBreakdown } from '../src/entities/Customer.js';
import { customerReviews } from '../src/systems/Reviews.js';
import { rounded } from '../src/utils/math.js';

test('customer types define quick, family and weekly baskets', () => {
  assert.deepEqual(CUSTOMER_TYPES.map((type) => type.id).sort(), ['family', 'quick', 'weekly']);

  let totalWeight = 0;
  for (const type of CUSTOMER_TYPES) {
    assert.ok(type.label, `${type.id} needs a label`);
    assert.equal(type.items.length, 2, `${type.id} needs a min/max basket`);
    const [min, max] = type.items;
    assert.ok(min >= 1 && max <= 8 && min <= max, `${type.id} basket is out of range`);
    assert.ok(
      type.patience[0] > 0 && type.patience[0] <= type.patience[1],
      `${type.id} patience is invalid`
    );
    assert.ok(type.priceTolerance > 1, `${type.id} must tolerate the market price`);
    assert.ok(type.tipRate > 0 && type.tipRate < 0.2, `${type.id} tip rate is invalid`);
    totalWeight += type.weight;
  }
  assert.ok(Math.abs(totalWeight - 1) < 1e-9, 'type weights should sum to one');
});

test('every shopper type can spawn and the picker is weighted', () => {
  let seed = 0x12345678;
  const random = () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const counts = Object.fromEntries(CUSTOMER_TYPES.map((type) => [type.id, 0]));
  const picks = 6000;
  for (let i = 0; i < picks; i += 1) counts[pickCustomerType(random).id] += 1;

  for (const type of CUSTOMER_TYPES) {
    assert.ok(counts[type.id] > picks * 0.1, `${type.id} is under-represented`);
  }
});

test('default prices are accepted and tolerance limits higher prices', () => {
  const state = defaultState();
  const game = { state };
  const market = marketPrice(game, 'milk');
  assert.ok(market > 0);
  assert.equal(priceAccepted(game, 'milk', 1.1), true);

  // 15% above market: weekly shoppers refuse it, quick stops still accept.
  state.sellPrices.milk = rounded(market * 1.15);
  assert.equal(priceAccepted(game, 'milk', 1.1), false);
  assert.equal(priceAccepted(game, 'milk', 1.22), true);

  // 50% above market is too expensive for every type.
  state.sellPrices.milk = rounded(market * 1.5);
  assert.equal(priceAccepted(game, 'milk', 1.22), false);

  // A wholesale spike raises the reference price, so a matching shelf price
  // stays acceptable instead of looking like gouging.
  state.prices.milk *= 4;
  const spiked = marketPrice(game, 'milk');
  assert.ok(spiked > market);
  state.sellPrices.milk = spiked;
  assert.equal(priceAccepted(game, 'milk', 1.1), true);
  assert.equal(priceAccepted(game, 'not-a-product', 1.1), false);
});

test('price-sensitive shoppers skip shelves above their tolerance', () => {
  const game = { state: defaultState() };
  const shelf = (productId, stock = 4) => ({ productId, stock });
  const weekly = CUSTOMER_TYPES.find((type) => type.id === 'weekly');
  const quick = CUSTOMER_TYPES.find((type) => type.id === 'quick');

  // milk sits 15% over the market reference: inside a quick stop's tolerance,
  // outside a weekly shopper's. bread is double the reference for everyone.
  game.state.sellPrices.milk = rounded(marketPrice(game, 'milk') * 1.15);
  game.state.sellPrices.bread = rounded(marketPrice(game, 'bread') * 2);
  const shelves = [shelf('bread'), shelf('milk'), shelf('eggs'), shelf('eggs', 0)];

  // The shopper never walks to the overpriced shelf, and an empty shelf is not
  // a browsing target either.
  assert.deepEqual(
    affordableShelves(game, shelves, weekly).map((s) => s.productId),
    ['eggs']
  );
  assert.deepEqual(
    affordableShelves(game, shelves, quick).map((s) => s.productId),
    ['milk', 'eggs']
  );

  // Nothing affordable means no browsing target at all: this is the state that
  // sends a shopper to the till with a partial basket or out of the door.
  game.state.sellPrices.eggs = rounded(marketPrice(game, 'eggs') * 2);
  assert.deepEqual(affordableShelves(game, shelves, weekly), []);
});

test('pricing feedback reports the market reference and refusals per product', () => {
  const game = { state: defaultState() };
  const shelf = (productId, stock = 4) => ({ productId, stock });
  const weekly = CUSTOMER_TYPES.find((type) => type.id === 'weekly');
  const quick = CUSTOMER_TYPES.find((type) => type.id === 'quick');

  // milk is inside the quick stop's tolerance but outside the weekly shopper's;
  // bread is above both. Empty shelves are never counted, and a second shelf
  // of the same product must not double the refusal count.
  game.state.sellPrices.milk = rounded(marketPrice(game, 'milk') * 1.15);
  game.state.sellPrices.bread = rounded(marketPrice(game, 'bread') * 2);
  const shelves = [shelf('bread'), shelf('milk'), shelf('milk'), shelf('eggs'), shelf('eggs', 0)];

  assert.ok(marketPrice(game, 'milk') > 0);
  assert.deepEqual(overpricedProducts(game, shelves, weekly), ['bread', 'milk']);
  assert.deepEqual(overpricedProducts(game, shelves, quick), ['bread']);

  // Each shopper adds one refusal per product, so the tab can show a per-day
  // count instead of a single "overpriced" flag.
  const stats = {};
  addPriceRejections(stats, overpricedProducts(game, shelves, weekly));
  addPriceRejections(stats, overpricedProducts(game, shelves, quick));
  assert.deepEqual(stats.priceRejections, { bread: 2, milk: 1 });
});

test('tips are paid only when the preferred category is found', () => {
  const game = { state: defaultState() };
  const weekly = CUSTOMER_TYPES.find((type) => type.id === 'weekly');
  const customer = { basket: ['milk', 'bread'], type: weekly, prefFound: false };

  const plain = saleBreakdown(game, customer);
  assert.ok(plain.subtotal > 0);
  assert.equal(plain.tip, 0);
  assert.equal(plain.total, plain.subtotal);

  customer.prefFound = true;
  const tipped = saleBreakdown(game, customer);
  assert.equal(tipped.subtotal, plain.subtotal);
  assert.equal(tipped.tip, rounded(tipped.subtotal * weekly.tipRate));
  assert.equal(tipped.total, rounded(tipped.subtotal + tipped.tip));

  const quick = CUSTOMER_TYPES.find((type) => type.id === 'quick');
  const quickSale = saleBreakdown(game, {
    basket: ['milk'],
    type: quick,
    prefFound: true
  });
  assert.equal(quickSale.tip, rounded(quickSale.subtotal * quick.tipRate));
});

test('customer reviews summarize the day and stay bounded', () => {
  const good = customerReviews({ day: 3, happy: 10, angry: 0, tips: 2 });
  assert.ok(good.length >= 1 && good.length <= 3);
  assert.ok(good.every((review) => review.stars >= 1 && review.stars <= 5));
  assert.ok(good.every((review) => review.author && review.text));
  assert.equal(new Set(good.map((review) => review.author)).size, good.length);
  assert.ok(good.some((review) => review.stars === 5));
  assert.deepEqual(good, customerReviews({ day: 3, happy: 10, angry: 0, tips: 2 }));

  const bad = customerReviews({
    day: 4,
    happy: 1,
    angry: 4,
    tips: 0,
    walkouts: 2,
    queueWalkouts: 1,
    emptyShelf: 2,
    overpriced: 3
  });
  assert.ok(bad.length >= 1 && bad.length <= 3);
  assert.ok(bad.every((review) => review.stars === 2));

  const quiet = customerReviews({});
  assert.ok(quiet.length >= 1 && quiet.length <= 3);
  assert.ok(quiet.every((review) => review.stars === 3));
});

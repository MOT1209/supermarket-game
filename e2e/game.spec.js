import { test, expect } from '@playwright/test';

async function startGame(page) {
  // Headless software WebGL is very slow. Simulate a hidden tab so the game
  // skips its render loop while DOM/state interactions stay testable.
  await page.addInitScript(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
  });
  await page.goto('/?e2e=1');
  await page.locator('#startBtn').click();
  await expect(page.locator('#startOverlay')).toBeHidden();
  await expect(page.locator('#loading')).toBeHidden();
}

// Keep the simulation running at full speed but skip software WebGL drawing.
// This exercises the real keyboard -> Input -> Player -> collision pipeline.
async function startLiveGame(page) {
  await page.goto('/?e2e=1&no_render=1');
  await page.waitForFunction(() => !!window.freshMart, null, { timeout: 60_000 });
  await page.locator('#startBtn').click();
  await expect(page.locator('#startOverlay')).toBeHidden();
  await page.evaluate(() => {
    const g = window.freshMart;
    g.ui.hideAll();
    g.setMode('playing');
    g.player.pos.set(0, 1.7, 26);
    g.player.yaw = 0;
    g.player.pitch = 0;
    g.player.updateCamera(1.7);
    g.input.clearKeys();
  });
  await page.waitForTimeout(150);
}

test('boots into the game without a fatal graphics error', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await startGame(page);

  await expect(page.locator('#fatalOverlay')).toBeHidden();
  await expect(page.locator('#hud')).toBeVisible();
  await expect(page.locator('#cashText')).toBeVisible();
  expect(errors).toEqual([]);
});

test('real keyboard events move the player, respect menus, blur and collision', async ({
  page
}) => {
  test.setTimeout(120_000);
  await startLiveGame(page);

  const position = () =>
    page.evaluate(() => ({ x: window.freshMart.player.pos.x, z: window.freshMart.player.pos.z }));
  const resetPlayer = async (x = 0, z = 26, yaw = 0) => {
    await page.evaluate(
      ({ x, z, yaw }) => {
        const g = window.freshMart;
        g.player.pos.set(x, 1.7, z);
        g.player.yaw = yaw;
        g.player.pitch = 0;
        g.player.updateCamera(1.7);
        g.lastTime = performance.now();
      },
      { x, z, yaw }
    );
    await page.waitForTimeout(60);
  };
  const hold = async (key, ms = 320) => {
    await page.keyboard.down(key);
    await page.waitForTimeout(ms);
    await page.keyboard.up(key);
    await page.waitForTimeout(60);
  };

  await resetPlayer();
  const start = await position();
  await hold('w');
  const afterW = await position();
  expect(afterW.z).toBeLessThan(start.z - 0.4);

  await resetPlayer();
  await hold('s');
  expect((await position()).z).toBeGreaterThan(26.4);

  await resetPlayer();
  await hold('a');
  expect((await position()).x).toBeLessThan(-0.4);

  await resetPlayer();
  await hold('d');
  expect((await position()).x).toBeGreaterThan(0.4);

  // Diagonal speed is normalised, not sqrt(2) times faster.
  await resetPlayer();
  await page.keyboard.down('w');
  await page.keyboard.down('d');
  await page.waitForTimeout(80);
  const diagonalAxes = await page.evaluate(() => {
    const a = window.freshMart.input.getMoveAxes();
    return Math.hypot(a.x, a.z);
  });
  expect(diagonalAxes).toBeGreaterThan(0.98);
  expect(diagonalAxes).toBeLessThan(1.02);
  await page.waitForTimeout(240);
  await page.keyboard.up('w');
  await page.keyboard.up('d');
  await page.waitForTimeout(60);
  const diagonal = await position();
  // The axes check above is the exact speed guarantee; also confirm the actual
  // player moved both forward and right from the real key events.
  expect(diagonal.x).toBeGreaterThan(0.3);
  expect(diagonal.z).toBeLessThan(25.7);

  // Releasing a key stops movement; a modal terminal blocks movement until closed.
  await resetPlayer();
  await hold('w', 200);
  const released = await position();
  await page.waitForTimeout(300);
  const still = await position();
  expect(Math.hypot(still.x - released.x, still.z - released.z)).toBeLessThan(0.03);

  await page.evaluate(() => window.freshMart.ui.openTerminal());
  await page.waitForTimeout(80);
  const menuStart = await position();
  await hold('w');
  const menuEnd = await position();
  expect(Math.hypot(menuEnd.x - menuStart.x, menuEnd.z - menuStart.z)).toBeLessThan(0.03);
  await page.evaluate(() => window.freshMart.ui.closeTerminal());
  await page.waitForTimeout(80);
  await hold('w');
  expect((await position()).z).toBeLessThan(26);

  // A pointer-lock rejection must not pause or disable WASD.
  await page.evaluate(() => window.freshMart.input.onLockError({ name: 'NotAllowedError' }));
  expect(await page.evaluate(() => window.freshMart.mode)).toBe('playing');
  await resetPlayer();
  await hold('w');
  expect((await position()).z).toBeLessThan(25.6);

  // Window blur clears held keys and pauses; resuming restores movement.
  await page.evaluate(() => dispatchEvent(new Event('blur')));
  await page.waitForTimeout(80);
  expect(await page.evaluate(() => window.freshMart.mode)).toBe('paused');
  expect(await page.evaluate(() => Object.keys(window.freshMart.input.keys).length)).toBe(0);
  await page.evaluate(() => window.freshMart.resumeGame());
  await page.waitForTimeout(80);
  await resetPlayer();
  await hold('w');
  expect((await position()).z).toBeLessThan(25.6);

  // Walking into a parked car stops at its collider instead of passing through.
  await resetPlayer(-33, 0, -Math.PI / 2);
  await hold('w', 900);
  expect((await position()).x).toBeLessThan(-30.2);

  // Paused frames must not advance vehicles, pedestrians or the player.
  await page.evaluate(() => window.freshMart.pauseGame());
  const frozen = await page.evaluate(() => {
    const g = window.freshMart;
    return {
      mode: g.mode,
      player: { x: g.player.pos.x, z: g.player.pos.z },
      vehicles: g.cityLife.vehicles.map((v) => v.u),
      peds: g.cityLife.peds.map((p) => [p.group.position.x, p.group.position.z])
    };
  });
  await page.waitForTimeout(450);
  const afterPause = await page.evaluate(() => {
    const g = window.freshMart;
    return {
      player: { x: g.player.pos.x, z: g.player.pos.z },
      vehicles: g.cityLife.vehicles.map((v) => v.u),
      peds: g.cityLife.peds.map((p) => [p.group.position.x, p.group.position.z])
    };
  });
  expect(frozen.mode).toBe('paused');
  expect(afterPause.player).toEqual(frozen.player);
  expect(afterPause.vehicles).toEqual(frozen.vehicles);
  expect(afterPause.peds).toEqual(frozen.peds);
});

test('pedestrians and traffic keep moving while the city is active', async ({ page }) => {
  await startLiveGame(page);
  const sample = () =>
    page.evaluate(() => {
      const g = window.freshMart;
      return {
        peds: g.cityLife.peds.map((p) => [p.group.position.x, p.group.position.z]),
        vehicles: g.cityLife.vehicles.map((v) => v.u)
      };
    });

  const before = await sample();
  await page.waitForTimeout(1800);
  const after = await sample();

  const movedPeds = before.peds.filter(([x, z], i) => {
    const next = after.peds[i];
    return next && Math.hypot(next[0] - x, next[1] - z) > 0.1;
  }).length;
  const movedVehicles = before.vehicles.filter(
    (u, i) => after.vehicles[i] !== undefined && Math.abs(after.vehicles[i] - u) > 0.1
  ).length;
  expect(movedPeds, 'pedestrians should walk rather than freeze').toBeGreaterThanOrEqual(2);
  expect(movedVehicles, 'traffic should keep moving').toBeGreaterThanOrEqual(2);
});

test('terminal renders stock, analytics and achievements tabs', async ({ page }) => {
  await startGame(page);
  await page.evaluate(() => window.freshMart.ui.openTerminal());

  await expect(page.locator('#terminalOverlay')).toBeVisible();
  await expect(page.locator('#tabContent')).toContainText('Wholesale boxes');

  await page.locator('[data-tab="analytics"]').click();
  await expect(page.locator('#tabContent')).toContainText('Store Analytics');

  await page.locator('[data-tab="achievements"]').click();
  await expect(page.locator('#tabContent')).toContainText('Achievements');
  await expect(page.locator('#tabContent')).toContainText('unlocked');

  await page.locator('#termClose').click();
  await expect(page.locator('#terminalOverlay')).toBeHidden();
});

test('ordering a box spends cash and spawns a delivery', async ({ page }) => {
  await startGame(page);
  await page.evaluate(() => window.freshMart.ui.openTerminal());

  const before = await page.evaluate(() => ({
    cash: window.freshMart.state.cash,
    boxes: window.freshMart.runtime.boxes.length
  }));
  await page.locator('#tabContent [data-buy]').first().click();
  const after = await page.evaluate(() => ({
    cash: window.freshMart.state.cash,
    boxes: window.freshMart.runtime.boxes.length
  }));

  expect(after.cash).toBeLessThan(before.cash);
  expect(after.boxes).toBeGreaterThan(before.boxes);
});

test('cash and card checkout pay the correct total and reject wrong amounts', async ({ page }) => {
  await startGame(page);

  const cash = await page.evaluate(() => {
    const g = window.freshMart;
    g.ui.hideAll();
    g.mode = 'playing';
    const customer = {
      basket: ['milk', 'bread'],
      state: 'queue',
      queueIndex: 0,
      character: { height: 1.7 },
      emoji: { material: { map: { dispose() {} } } }
    };
    g.runtime.customers.push(customer);
    const before = g.state.cash;
    const revenueBefore = g.state.lifetimeRevenue;
    const random = Math.random;
    Math.random = () => 0.9;
    g.checkout.open(customer);
    Math.random = random;

    const body = document.querySelector('#checkoutBody');
    const total = Number(body.querySelector('.stat b').textContent.replace('$', ''));
    const change = parseFloat(
      body.textContent
        .split('Give exact change:')[1]
        .split('Change given')[0]
        .replace(/[^0-9.]/g, '')
    );
    body.querySelector('.den[data-v="100"]').click();
    body.querySelector('#confirmCash').click();
    const wrong = { cash: g.state.cash, mode: g.mode };
    body.querySelector('#clearChange').click();

    let cents = Math.round(change * 100);
    for (const d of [100, 50, 20, 10, 5, 2, 1, 0.5, 0.25, 0.1, 0.05, 0.01]) {
      const dc = Math.round(d * 100);
      while (cents >= dc) {
        body.querySelector(`.den[data-v="${d}"]`).click();
        cents -= dc;
      }
    }
    body.querySelector('#confirmCash').click();
    return {
      before,
      revenueBefore,
      total,
      change,
      wrong,
      leftovers: cents,
      after: g.state.cash,
      revenueAfter: g.state.lifetimeRevenue,
      state: customer.state,
      mode: g.mode
    };
  });

  expect(cash.total).toBeGreaterThan(0);
  expect(cash.wrong.cash).toBe(cash.before);
  expect(cash.wrong.mode).toBe('modal');
  expect(cash.leftovers).toBe(0);
  expect(cash.after).toBeCloseTo(cash.before + cash.total, 2);
  expect(cash.revenueAfter).toBeCloseTo(cash.revenueBefore + cash.total, 2);
  expect(cash.state).toBe('happy');
  expect(cash.mode).toBe('playing');

  const card = await page.evaluate(() => {
    const g = window.freshMart;
    const customer = {
      basket: ['milk'],
      state: 'queue',
      queueIndex: 0,
      character: { height: 1.7 },
      emoji: { material: { map: { dispose() {} } } }
    };
    g.runtime.customers.push(customer);
    const before = g.state.cash;
    const revenueBefore = g.state.lifetimeRevenue;
    const random = Math.random;
    Math.random = () => 0.1;
    g.checkout.open(customer);
    Math.random = random;

    const body = document.querySelector('#checkoutBody');
    const total = Number(body.querySelector('.stat b').textContent.replace('$', ''));
    body.querySelector('#cardInput').value = String(total + 1);
    body.querySelector('#confirmCard').click();
    const wrong = { cash: g.state.cash, mode: g.mode };
    body.querySelector('#cardInput').value = total.toFixed(2);
    body.querySelector('#confirmCard').click();
    return {
      before,
      revenueBefore,
      total,
      wrong,
      after: g.state.cash,
      revenueAfter: g.state.lifetimeRevenue,
      state: customer.state
    };
  });

  expect(card.wrong.cash).toBe(card.before);
  expect(card.wrong.mode).toBe('modal');
  expect(card.after).toBeCloseTo(card.before + card.total, 2);
  expect(card.revenueAfter).toBeCloseTo(card.revenueBefore + card.total, 2);
  expect(card.state).toBe('happy');
});

test('a spawned shopper pays a tip that appears in the daily report', async ({ page }) => {
  test.setTimeout(120_000);
  await startLiveGame(page);

  // Force a real customer through the normal spawn path instead of building a
  // bare checkout stub. A zero random makes the spawn roll deterministic; the
  // GLB still loads asynchronously.
  await page.evaluate(() => {
    const g = window.freshMart;
    g.state.reputation = 5;
    const random = Math.random;
    Math.random = () => 0;
    g.updateClock(0.05);
    Math.random = random;
  });
  await page.waitForFunction(() => window.freshMart.runtime.customers.length > 0, null, {
    timeout: 30_000
  });

  const result = await page.evaluate(() => {
    const g = window.freshMart;
    const customer = g.runtime.customers[0];
    customer.basket = ['milk', 'bread'];
    customer.prefFound = true;
    customer.state = 'wait';
    customer.queueIndex = 0;
    customer.timer = 0;
    customer.patience = 999;

    const before = g.state.cash;
    const random = Math.random;
    Math.random = () => 0.1; // card payment
    g.checkout.open(customer);
    Math.random = random;

    const subtotal =
      Math.round(
        customer.basket.reduce((sum, pid) => sum + (g.state.sellPrices[pid] ?? 0), 0) * 100
      ) / 100;
    const body = document.querySelector('#checkoutBody');
    const total = Number(body.querySelector('.stat b').textContent.replace('$', ''));
    const checkoutText = body.textContent;
    body.querySelector('#cardInput').value = total.toFixed(2);
    body.querySelector('#confirmCard').click();

    const tips = g.runtime.stats.tips;
    const after = g.state.cash;
    g.closeStore();

    return {
      before,
      after,
      subtotal,
      total,
      tips,
      expectedTip: Math.round(subtotal * customer.type.tipRate * 100) / 100,
      typeLabel: customer.type.label,
      customerState: customer.state,
      checkoutText,
      summary: document.querySelector('#summaryBody').textContent,
      reviews: document.querySelectorAll('#summaryBody .review').length,
      reviewStars: document.querySelectorAll('#summaryBody .review-stars').length
    };
  });

  expect(result.typeLabel.length).toBeGreaterThan(2);
  expect(result.customerState).toBe('happy');
  expect(result.checkoutText).toMatch(/tip/i);
  expect(result.tips).toBeCloseTo(result.expectedTip, 2);
  expect(result.total).toBeCloseTo(result.subtotal + result.expectedTip, 2);
  expect(result.after).toBeCloseTo(result.before + result.total, 2);
  expect(result.summary).toContain('Customer Tips');
  expect(result.summary).toContain('Customer reviews');
  expect(result.reviews).toBeGreaterThan(0);
  expect(result.reviewStars).toBe(result.reviews);
});

test('placing a shelf survives saving and reloading the page', async ({ page }) => {
  await startGame(page);

  const placed = await page.evaluate(() => {
    const g = window.freshMart;
    g.ui.hideAll();
    g.mode = 'playing';
    g.player.setView('first');
    const build = g.buildSystem;
    build.enabled = true;
    build.setCatalog('shelf');
    build.setProduct('milk');
    build.rotation = 0;
    const before = g.state.shelves.length;

    let spot = null;
    for (const [x, z] of [
      [0, 0],
      [3, 0],
      [-3, 0],
      [0, -3],
      [3, -3],
      [-3, -3],
      [0, 3]
    ]) {
      g.player.pos.set(x, 1.7, z + 2.2);
      g.player.yaw = 0;
      g.player.pitch = 0;
      g.player.updateCamera(1.7);
      if (build.validateAt(x, z, 0).ok) {
        spot = [x, z];
        break;
      }
    }
    if (!spot) return { ok: false };
    build.confirmPlace();
    g.save(true, true);
    return { ok: true, before, after: g.state.shelves.length, shelf: g.state.shelves.at(-1) };
  });

  expect(placed.ok).toBe(true);
  expect(placed.after).toBe(placed.before + 1);
  expect(placed.shelf.productId).toBe('milk');

  await page.reload();
  const loaded = await page.evaluate(() => {
    const g = window.freshMart;
    return { shelves: g.state.shelves, runtime: g.runtime.shelves.length };
  });
  expect(loaded.shelves).toHaveLength(placed.after);
  expect(loaded.shelves.at(-1)).toMatchObject({
    productId: 'milk',
    x: placed.shelf.x,
    z: placed.shelf.z,
    rot: placed.shelf.rot
  });
  expect(loaded.runtime).toBe(placed.after);
});

test('every neighbouring business opens its counter with working offers', async ({ page }) => {
  await startGame(page);

  const shops = await page.evaluate(() => {
    const g = window.freshMart;
    g.ui.hideAll();
    g.mode = 'playing';
    g.player.setView('first');
    const results = [];
    for (const shop of g.city.shopWorld.shops.values()) {
      const business = shop.business;
      g.scene.updateMatrixWorld(true);
      g.player.pos.set(business.entrance.x, 1.7, business.counter.z - 1.5);
      g.player.yaw = Math.PI;
      g.player.pitch = -0.4;
      g.player.updateCamera(1.7);
      g.onPrimaryAction();
      const ui = g.ui.shopUI;
      results.push({
        id: business.id,
        open: ui.isOpen(),
        title: ui.el?.querySelector('#shopTitle')?.textContent,
        offers: ui.el?.querySelectorAll('[data-offer]').length ?? 0
      });
      ui.hide?.();
    }
    return results;
  });

  expect(shops.map((s) => s.id).sort()).toEqual([
    'bakery',
    'cafe',
    'clothing',
    'electronics',
    'pharmacy'
  ]);
  for (const shop of shops) {
    expect(shop.open, `${shop.id} counter should open`).toBe(true);
    expect(shop.title?.length, `${shop.id} should render its name`).toBeGreaterThan(2);
    expect(shop.offers, `${shop.id} should list offers`).toBeGreaterThan(1);
  }
});

test('an online order reserves stock, packs at the table and pays at pickup', async ({ page }) => {
  test.setTimeout(120_000);
  await startLiveGame(page);

  const order = await page.evaluate(() => {
    const g = window.freshMart;
    g.ui.openTerminal();
    const first = g.state.onlineOrders.available[0];
    return first
      ? {
          id: first.id,
          items: first.items,
          stock: first.items.map((item) => ({
            productId: item.productId,
            qty: item.qty,
            have: g.runtime.shelves
              .filter((shelf) => shelf.productId === item.productId)
              .reduce((sum, shelf) => sum + shelf.stock, 0)
          }))
        }
      : null;
  });
  expect(order, 'the daily generator should provide an order').not.toBeNull();

  await page.locator('[data-tab="online"]').click();
  await expect(page.locator('#tabContent')).toContainText('Online Orders');
  await page.locator('#tabContent [data-order-accept]').first().click();
  await expect(page.locator('#tabContent')).toContainText('Active order');

  const accepted = await page.evaluate((order) => {
    const g = window.freshMart;
    return {
      active: g.state.onlineOrders.active?.id,
      packed: g.state.onlineOrders.active?.packed,
      stock: order.items.map((item) => ({
        productId: item.productId,
        have: g.runtime.shelves
          .filter((shelf) => shelf.productId === item.productId)
          .reduce((sum, shelf) => sum + shelf.stock, 0)
      }))
    };
  }, order);
  expect(accepted.active).toBe(order.id);
  expect(accepted.packed).toBe(false);
  for (let i = 0; i < order.items.length; i += 1) {
    expect(accepted.stock[i].have).toBe(order.stock[i].have - order.items[i].qty);
  }

  await page.locator('#termClose').click();
  await page.evaluate(() => {
    const g = window.freshMart;
    g.player.pos.set(9, 1.7, 5.6);
    g.player.yaw = 0;
    g.player.pitch = -0.1;
    g.player.updateCamera(1.7);
    g.scene.updateMatrixWorld(true);
    g.lastTime = performance.now();
  });
  await page.waitForTimeout(100);
  await page.keyboard.press('e');
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => window.freshMart.state.onlineOrders.active?.packed)).toBe(true);

  const cashBefore = await page.evaluate(() => window.freshMart.state.cash);
  await page.evaluate(() => {
    const g = window.freshMart;
    g.player.pos.set(8, 1.7, 15);
    g.player.yaw = 0;
    g.player.pitch = 0;
    g.player.updateCamera(1.7);
    g.scene.updateMatrixWorld(true);
    g.lastTime = performance.now();
  });
  await page.waitForTimeout(100);
  await page.keyboard.press('e');
  await page.waitForTimeout(100);

  const completed = await page.evaluate(() => ({
    active: window.freshMart.state.onlineOrders.active,
    cash: window.freshMart.state.cash,
    history: window.freshMart.state.onlineOrders.history[0]
  }));
  expect(completed.active).toBeNull();
  expect(completed.history.status).toBe('completed');
  const bonus = Math.round((completed.history.total - completed.history.reward) * 100) / 100;
  expect(completed.cash).toBeCloseTo(cashBefore + completed.history.total, 2);
  expect(bonus).toBeGreaterThanOrEqual(0);
  expect(bonus).toBeLessThanOrEqual(completed.history.bonus);
});

test('an accepted online order survives saving and reloading the page', async ({ page }) => {
  test.setTimeout(120_000);
  await startLiveGame(page);

  const order = await page.evaluate(() => {
    const g = window.freshMart;
    g.ui.openTerminal();
    const first = g.state.onlineOrders.available[0];
    return first ? { id: first.id, items: first.items, reward: first.reward } : null;
  });
  expect(order).not.toBeNull();

  await page.locator('[data-tab="online"]').click();
  await page.locator('#tabContent [data-order-accept]').first().click();
  await expect(page.locator('#tabContent')).toContainText('Active order');
  const saved = await page.evaluate(() => {
    const g = window.freshMart;
    g.save(true, true);
    return { id: g.state.onlineOrders.active?.id, items: g.state.onlineOrders.active?.items };
  });
  expect(saved.id).toBe(order.id);

  await page.reload();
  await page.waitForFunction(() => !!window.freshMart?.state?.onlineOrders);
  const restored = await page.evaluate(() => ({
    id: window.freshMart.state.onlineOrders.active?.id,
    items: window.freshMart.state.onlineOrders.active?.items,
    reward: window.freshMart.state.onlineOrders.active?.reward,
    history: window.freshMart.state.onlineOrders.history.length
  }));
  expect(restored.id).toBe(order.id);
  expect(restored.items).toEqual(saved.items);
  expect(restored.reward).toBe(order.reward);
  expect(restored.history).toBe(0);
});

test('closing the day shows the report and advances to the next day', async ({ page }) => {
  await startGame(page);
  const day = await page.evaluate(() => window.freshMart.state.day);

  await page.evaluate(() => window.freshMart.closeStore());
  await expect(page.locator('#summaryOverlay')).toBeVisible();
  await expect(page.locator('#summaryBody')).toContainText('Total Revenue');

  await page.locator('#nextDayBtn').click();
  await expect(page.locator('#summaryOverlay')).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.freshMart.state.day)).toBe(day + 1);
});

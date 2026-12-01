import {
  PRODUCTS, LICENSES, sellPrice, maxSpots, MAX_LEVEL,
  MIN_MARKUP, MAX_MARKUP, SELL_MARKUP, demandFactor,
  WAGE_RESTOCKER, WAGE_CASHIER
} from '../data/products.js';
import { money, rounded } from '../utils/math.js';
import {
  orderBox, buyLicense, buyFurniture, expandStore, hire, setStoreName
} from '../systems/EconomySystem.js';

import { t, productName } from '../i18n/i18n.js';

export default class TerminalUI {
  constructor(game, ui) {
    this.game = game;
    this.ui = ui;
    this.activeTab = 'stock';
  }

  render() {
    const g = this.game, el = this.ui.el;
    el.termCash.textContent = money(g.state.cash);
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === this.activeTab));
    let h = '';
    const tab = this.activeTab;

    if (tab === 'stock') {
      h = (g.state.saleDay ? `<div class="sale">${t('stock.saleBanner')}</div>` : '') + '<h2>Wholesale boxes (delivered outside)</h2><p class="small">Prices change daily. ↓ green = cheap, ↑ red = expensive. One box = 4–8 items.</p><div class="grid">';
      for (const pid in PRODUCTS) {
        const p = PRODUCTS[pid];
        if (p.license && !g.state.licenses.includes(p.license)) continue;
        const price = g.state.prices[pid], tr = g.state.trends[pid];
        const cls = tr > 0 ? 'up' : tr < 0 ? 'down' : '';
        const arrow = tr > 0 ? '▲' : tr < 0 ? '▼' : '—';
        h += `<div class="tile"><h3>${p.name}</h3><div>Wholesale: <span class="price">${money(price)}</span> <span class="${cls}">${arrow}</span></div>
          <div class="small">Shelves sell for ${money(sellPrice(pid, g.state))} each</div>
          <button class="btn" data-buy="${pid}" style="margin-top:8px">Order box (${money(rounded(price * 6))})</button></div>`;
      }
      h += '</div>';
    } else if (tab === 'licenses') {
      h = '<h2>Product Licenses</h2><div class="grid">';
      for (const l of LICENSES) {
        const owned = g.state.licenses.includes(l.id);
        h += `<div class="tile"><h3>📜 ${l.name}</h3><div class="small">Unlocks ${PRODUCTS[l.product].name}</div>
          ${owned ? '<div class="badge">Owned</div>' : `<button class="btn" data-lic="${l.id}" ${g.state.cash < l.cost ? 'disabled' : ''}>Buy ${money(l.cost)}</button>`}</div>`;
      }
      h += '</div>';
    } else if (tab === 'build') {
      const max = maxSpots(g.state.level), used = g.state.shelves.length;
      h = `<h2>Build & Expand</h2><p>Shelf / fridge capacity: <b>12 items</b>. Store level <b>${g.state.level}</b> — ${used}/${max} spots used.</p>
        <div class="row"><button class="btn" data-build="shelf" ${used >= max || g.state.cash < 150 ? 'disabled' : ''}>＋ Shelf ($150)</button>
        <button class="btn" data-build="fridge" ${used >= max || g.state.cash < 280 ? 'disabled' : ''}>＋ Refrigerator ($280)</button>
        ${g.state.level >= MAX_LEVEL
          ? '<button class="btn alt" disabled>🏬 Store fully expanded</button>'
          : `<button class="btn alt" data-expand="1" ${g.state.cash < 400 * g.state.level ? 'disabled' : ''}>🏬 Expand Store (${money(400 * g.state.level)}) — +4 spots</button>`}</div>
        <h2>Placed shelves</h2>`;
      g.state.shelves.forEach(sh => {
        h += `<div class="stat"><span>${PRODUCTS[sh.productId].name} ${sh.fridge ? '(fridge)' : ''} — spot ${sh.spot + 1}${PRODUCTS[sh.productId].cold && !sh.fridge ? ` <span class="up">${t('prompt.needsFridge')}</span>` : ''}</span><span>stock ${sh.stock}</span></div>`;
      });
      if (used < max) {
        const opts = Object.keys(PRODUCTS)
          .filter(pid => !PRODUCTS[pid].license || g.state.licenses.includes(PRODUCTS[pid].license))
          .map(pid => `<option value="${pid}">${PRODUCTS[pid].name}</option>`).join('');
        h += `<label>Product for new shelf:</label><select id="newShelfProduct">${opts}</select><p class="small">Select a product, then click a buy button above.</p>`;
      }
    } else if (tab === 'pricing') {
      h = `<h2>${t('price.title')}</h2><p class="small">${t('price.help')}</p>
        <label>${t('price.markup')}: <b id="markupVal"></b></label>
        <input type="range" id="markupSlider" min="${MIN_MARKUP * 100}" max="${MAX_MARKUP * 100}" step="5" value="${Math.round(g.state.markup * 100)}">
        <div class="row" style="justify-content:space-between"><span class="small">${t('price.cheap')}</span><button class="btn gray" id="markupReset">${t('price.reset', { v: SELL_MARKUP })}</button><span class="small">${t('price.pricey')}</span></div>
        <div class="stat"><span>${t('price.traffic')}</span><b id="trafficVal"></b></div>
        <div class="stat"><span>${t('price.margin')}</span><b id="marginVal"></b></div>
        <div class="grid" id="priceList"></div>`;
    } else if (tab === 'staff') {
      h = '<h2>Hire Staff</h2><p class="small">Wages are deducted at the end of each day.</p><div class="grid">';
      h += `<div class="tile"><h3>📦 Restocker</h3><div class="small">Auto-moves delivery boxes to shelves.</div><div>Wage ${money(WAGE_RESTOCKER)}/day</div>
        ${g.state.staff.restocker ? '<div class="badge">Hired</div>' : `<button class="btn" data-hire="restocker" ${g.state.cash < WAGE_RESTOCKER ? 'disabled' : ''}>Hire</button>`}</div>`;
      h += `<div class="tile"><h3>💁 Cashier</h3><div class="small">Auto-scans & checks out customers.</div><div>Wage ${money(WAGE_CASHIER)}/day</div>
        ${g.state.staff.cashier ? '<div class="badge">Hired</div>' : `<button class="btn" data-hire="cashier" ${g.state.cash < WAGE_CASHIER ? 'disabled' : ''}>Hire</button>`}</div>`;
      h += '</div>';
    } else if (tab === 'custom') {
      h = `<h2>Store Customization</h2><label>Store sign name</label>
        <input type="text" id="nameInput" maxlength="14" value="${g.state.storeName.replace(/"/g, '&quot;')}">
        <button class="btn" id="renameBtn">Update Sign</button>
        <p class="small">The 3D sign above the entrance updates instantly.</p>`;
    }

    el.tabContent.innerHTML = h;
    el.tabContent.querySelectorAll('[data-buy]').forEach(b => b.onclick = () => { orderBox(g, b.dataset.buy); this.render(); });
    el.tabContent.querySelectorAll('[data-lic]').forEach(b => b.onclick = () => { buyLicense(g, b.dataset.lic); this.render(); });
    el.tabContent.querySelectorAll('[data-build]').forEach(b => b.onclick = () => { buyFurniture(g, b.dataset.build); this.render(); });
    el.tabContent.querySelectorAll('[data-expand]').forEach(b => b.onclick = () => { expandStore(g); this.render(); });
    el.tabContent.querySelectorAll('[data-hire]').forEach(b => b.onclick = () => { hire(g, b.dataset.hire); this.render(); });
    if (tab === 'pricing') this.bindPricing();
    const rename = document.getElementById('renameBtn');
    if (rename) rename.onclick = () => {
      const v = document.getElementById('nameInput').value.trim().toUpperCase() || 'FRESH MART';
      setStoreName(g, v);
      this.render();
    };
  }

  bindPricing() {
    const g = this.game;
    const slider = document.getElementById('markupSlider');
    const show = () => {
      const m = g.state.markup;
      document.getElementById('markupVal').textContent = `×${m.toFixed(2)}`;
      const traffic = Math.round(demandFactor(m) * 100);
      const tv = document.getElementById('trafficVal');
      tv.textContent = `${traffic}%`;
      tv.style.color = traffic >= 100 ? '#8ff0a4' : traffic >= 70 ? '#ffd76b' : '#ff7b6b';
      document.getElementById('marginVal').textContent = `${Math.round((m - 1) * 100)}%`;
      document.getElementById('priceList').innerHTML = Object.keys(PRODUCTS)
        .filter(pid => !PRODUCTS[pid].license || g.state.licenses.includes(PRODUCTS[pid].license))
        .map(pid => `<div class="tile"><h3>${productName(pid)}</h3>${t('price.row', { cost: money(g.state.prices[pid]), sell: money(sellPrice(pid, g.state)) })}</div>`)
        .join('');
    };
    slider.oninput = () => { g.state.markup = parseInt(slider.value, 10) / 100; show(); };
    slider.onchange = () => g.save();
    document.getElementById('markupReset').onclick = () => {
      g.state.markup = SELL_MARKUP;
      slider.value = Math.round(SELL_MARKUP * 100);
      show();
      g.save();
    };
    show();
  }
}

import {
  PRODUCTS, LICENSES, sellPrice, maxSpots, MAX_LEVEL,
  MIN_MARKUP, MAX_MARKUP, SELL_MARKUP, demandFactor, SHELF_CAPACITY, BOX_COST_MULTIPLIER,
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
    document.querySelectorAll('.tab').forEach(tb => tb.classList.toggle('active', tb.dataset.tab === this.activeTab));
    let h = '';
    const tab = this.activeTab;
    const owned = pid => !PRODUCTS[pid].license || g.state.licenses.includes(PRODUCTS[pid].license);
    const price = v => `<span class="money">${money(v)}</span>`;

    if (tab === 'stock') {
      h = (g.state.saleDay ? `<div class="sale">${t('stock.saleBanner')}</div>` : '')
        + `<h2>${t('stock.title')}</h2><p class="small">${t('stock.help')}</p><div class="grid">`;
      for (const pid in PRODUCTS) {
        if (!owned(pid)) continue;
        const cost = g.state.prices[pid], tr = g.state.trends[pid];
        const cls = tr > 0 ? 'up' : tr < 0 ? 'down' : '';
        const arrow = tr > 0 ? '▲' : tr < 0 ? '▼' : '—';
        h += `<div class="tile"><h3>${productName(pid)}</h3><div>${t('stock.wholesale')}: <span class="price money">${money(cost)}</span> <span class="${cls}">${arrow}</span></div>
          <div class="small">${t('stock.sellsFor', { price: price(sellPrice(pid, g.state)) })}</div>
          <button class="btn" data-buy="${pid}" style="margin-top:8px">${t('stock.order', { price: money(rounded(cost * BOX_COST_MULTIPLIER)) })}</button></div>`;
      }
      h += '</div>';
    } else if (tab === 'licenses') {
      h = `<h2>${t('lic.title')}</h2><div class="grid">`;
      for (const l of LICENSES) {
        const has = g.state.licenses.includes(l.id);
        h += `<div class="tile"><h3>📜 ${t('lic.name', { name: productName(l.product) })}</h3><div class="small">${t('lic.unlocks', { name: productName(l.product) })}</div>
          ${has ? `<div class="badge">${t('lic.owned')}</div>` : `<button class="btn" data-lic="${l.id}" ${g.state.cash < l.cost ? 'disabled' : ''}>${t('lic.buy', { price: money(l.cost) })}</button>`}</div>`;
      }
      h += '</div>';
    } else if (tab === 'build') {
      const max = maxSpots(g.state.level), used = g.state.shelves.length;
      h = `<h2>${t('build.title')}</h2><p>${t('build.info', { cap: SHELF_CAPACITY, level: g.state.level, used, max })}</p>
        <div class="row"><button class="btn" data-build="shelf" ${used >= max || g.state.cash < 150 ? 'disabled' : ''}>${t('build.shelf', { price: money(150) })}</button>
        <button class="btn" data-build="fridge" ${used >= max || g.state.cash < 280 ? 'disabled' : ''}>${t('build.fridge', { price: money(280) })}</button>
        ${g.state.level >= MAX_LEVEL
          ? `<button class="btn alt" disabled>${t('build.maxed')}</button>`
          : `<button class="btn alt" data-expand="1" ${g.state.cash < 400 * g.state.level ? 'disabled' : ''}>${t('build.expand', { price: money(400 * g.state.level) })}</button>`}</div>
        <h2>${t('build.placed')}</h2>`;
      g.state.shelves.forEach(sh => {
        const warn = PRODUCTS[sh.productId].cold && !sh.fridge ? ` <span class="up">${t('prompt.needsFridge')}</span>` : '';
        h += `<div class="stat"><span>${productName(sh.productId)} ${sh.fridge ? t('build.fridgeTag') : ''} — ${t('build.spot', { n: sh.spot + 1 })}${warn}</span><span>${t('build.stock', { n: sh.stock })}</span></div>`;
      });
      if (used < max) {
        const opts = Object.keys(PRODUCTS).filter(owned)
          .map(pid => `<option value="${pid}">${productName(pid)}${PRODUCTS[pid].cold ? ' ❄' : ''}</option>`).join('');
        h += `<label>${t('build.productFor')}</label><select id="newShelfProduct">${opts}</select><p class="small">${t('build.selectHelp')}</p>`;
      }
    } else if (tab === 'pricing') {
      h = `<h2>${t('price.title')}</h2><p class="small">${t('price.help')}</p>
        <label>${t('price.markup')}: <b id="markupVal" dir="ltr"></b></label>
        <input type="range" id="markupSlider" min="${MIN_MARKUP * 100}" max="${MAX_MARKUP * 100}" step="5" value="${Math.round(g.state.markup * 100)}" dir="ltr">
        <div class="row" style="justify-content:space-between"><span class="small">${t('price.cheap')}</span><button class="btn gray" id="markupReset">${t('price.reset', { v: SELL_MARKUP })}</button><span class="small">${t('price.pricey')}</span></div>
        <div class="stat"><span>${t('price.traffic')}</span><b id="trafficVal" dir="ltr"></b></div>
        <div class="stat"><span>${t('price.margin')}</span><b id="marginVal" dir="ltr"></b></div>
        <div class="grid" id="priceList"></div>`;
    } else if (tab === 'staff') {
      const staffTile = (role, icon, wage) => `<div class="tile"><h3>${icon} ${t('staff.' + role)}</h3><div class="small">${t('staff.' + role + 'Desc')}</div><div>${t('staff.wage', { price: price(wage) })}</div>
        ${g.state.staff[role] ? `<div class="badge">${t('staff.hired')}</div>` : `<button class="btn" data-hire="${role}" ${g.state.cash < wage ? 'disabled' : ''}>${t('staff.hire')}</button>`}</div>`;
      h = `<h2>${t('staff.title')}</h2><p class="small">${t('staff.help')}</p><div class="grid">`
        + staffTile('restocker', '📦', WAGE_RESTOCKER) + staffTile('cashier', '💁', WAGE_CASHIER) + '</div>';
    } else if (tab === 'custom') {
      h = `<h2>${t('custom.title')}</h2><label>${t('custom.sign')}</label>
        <input type="text" id="nameInput" maxlength="14" value="${g.state.storeName.replace(/"/g, '&quot;')}">
        <button class="btn" id="renameBtn">${t('custom.update')}</button>
        <p class="small">${t('custom.help')}</p>`;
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

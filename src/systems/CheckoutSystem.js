import { DENOMS, PRODUCTS, sellPrice } from '../data/products.js';
import { money, rounded } from '../utils/math.js';
import { basketTotal, showEmoji, reindexQueue, leaveQueue } from '../entities/Customer.js';
import { changeRep } from './Reputation.js';
import { t, productName } from '../i18n/i18n.js';

export default class CheckoutSystem {
  constructor(game) { this.game = game; }

  open(c) {
    const game = this.game;
    game.runtime.checkoutCustomer = c;
    game.mode = 'modal';
    game.input.exitLock();
    const total = basketTotal(game, c);
    const list = c.basket.map(pid => `<li>${productName(pid)} — <span class="money">${money(sellPrice(pid, game.state))}</span></li>`).join('');
    const byCard = Math.random() < 0.5;
    let html = `<p>${t('co.basket')}</p><ul class="basket">${list || `<li>${t('co.nothing')}</li>`}</ul>
      <div class="stat"><span>${t('co.total')}</span><b class="money">${money(total)}</b></div>`;

    if (byCard) {
      html += `<h2>${t('co.card')}</h2><p>${t('co.cardHelp')}</p>
        <input type="number" id="cardInput" step="0.01" placeholder="0.00" inputmode="decimal" dir="ltr">
        <div class="row"><button class="btn" id="confirmCard">${t('co.charge')}</button><button class="btn gray" id="cancelCheckout">${t('co.cancel')}</button></div>`;
    } else {
      const bill = [10, 20, 50, 100].find(b => b >= total) || 100;
      html += `<h2>${t('co.cash')}</h2><p>${t('co.cashHelp', { bill: `<b class="money">${money(bill)}</b>`, change: `<b class="money">${money(rounded(bill - total))}</b>` })}</p>
        <div class="stat"><span>${t('co.changeGiven')}</span><b id="changeGiven" class="money">$0.00</b></div>
        <div class="denoms" dir="ltr">${DENOMS.map(d => `<button class="btn alt den" data-v="${d}">${d < 1 ? d : '$' + d}</button>`).join('')}</div>
        <div class="row"><button class="btn" id="confirmCash">${t('co.give')}</button><button class="btn gray" id="clearChange">${t('co.clear')}</button><button class="btn gray" id="cancelCheckout">${t('co.cancel')}</button></div>`;
    }
    game.ui.showCheckout(html);

    if (byCard) {
      document.getElementById('confirmCard').onclick = () => {
        const v = parseFloat(document.getElementById('cardInput').value);
        if (!isNaN(v) && Math.abs(v - total) < 0.005) this.finish(c, true, total);
        else { game.audio.play('error'); game.ui.toast(t('toast.wrongAmount')); }
      };
    } else {
      let given = 0;
      const disp = document.getElementById('changeGiven');
      document.querySelectorAll('#checkoutBody .den').forEach(b => {
        b.onclick = () => {
          given = rounded(given + parseFloat(b.dataset.v));
          disp.textContent = money(given);
          game.audio.play('coin');
        };
      });
      document.getElementById('clearChange').onclick = () => { given = 0; disp.textContent = '$0.00'; };
      document.getElementById('confirmCash').onclick = () => {
        const need = rounded(([10, 20, 50, 100].find(b => b >= total) || 100) - total);
        if (Math.abs(given - need) < 0.005) this.finish(c, true, total);
        else { game.audio.play('error'); game.ui.toast(t('toast.wrongChange')); }
      };
    }
    document.getElementById('cancelCheckout').onclick = () => this.cancel();
  }

  cancel() {
    const game = this.game;
    game.runtime.checkoutCustomer = null;
    game.ui.hide('checkout');
    game.mode = 'playing';
    game.input.requestLock();
  }

  finish(c, ok, total) {
    const game = this.game;
    game.ui.hide('checkout');
    game.runtime.checkoutCustomer = null;
    game.mode = 'playing';
    game.input.requestLock();
    if (ok) {
      game.state.cash = rounded(game.state.cash + total);
      game.state.lifetimeRevenue += total;
      game.runtime.stats.revenue += total;
      game.runtime.stats.happy++;
      changeRep(game, 1);
      leaveQueue(c);
      game.audio.play('success');
      showEmoji(c, '😊', 2.5);
      c.state = 'happy';
    } else {
      game.runtime.stats.angry++;
      changeRep(game, -3);
      leaveQueue(c);
      game.audio.play('error');
      showEmoji(c, '😠', 2.5);
      c.state = 'angry';
    }
    game.ui.updateHUD();
    game.save();
    reindexQueue(game);
  }
}

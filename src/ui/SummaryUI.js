import { money } from '../utils/math.js';
import { t } from '../i18n/i18n.js';
import { objectiveText } from '../systems/Objectives.js';

const row = (label, value, style = '') =>
  `<div class="stat"${style ? ` style="${style}"` : ''}><span>${label}</span><b${value.cls ? ` class="${value.cls}"` : ''}${value.color ? ` style="color:${value.color}"` : ''}>${value.text ?? value}</b></div>`;

export default class SummaryUI {
  constructor(game, ui) {
    this.game = game;
    this.ui = ui;
  }

  render(data) {
    const el = this.ui.el;
    el.sumDay.textContent = t('sum.day', { day: data.day });
    const repDelta = Math.round(data.repEnd - data.repStart);
    const repColor = repDelta > 0 ? '#8ff0a4' : repDelta < 0 ? '#ff7b6b' : '#ffe08a';
    let h = '';
    h += row(t('sum.revenue'), { text: money(data.revenue), cls: 'money' });
    h += row(t('sum.stock'), { text: money(data.stockCost), cls: 'money' });
    h += row(t('sum.wages'), { text: money(data.wages), cls: 'money' });
    h += row(t('sum.recycle'), { text: money(data.recycle), cls: 'money' });
    if (data.goalRewards) h += row(t('sum.goalRewards'), { text: money(data.goalRewards), cls: 'money' });
    h += row(t('sum.net'), { text: money(data.net), color: data.net >= 0 ? '#8ff0a4' : '#ff7b6b' }, 'border-color:#6fe089');
    h += row(t('sum.happy'), data.happy);
    h += row(t('sum.angry'), data.angry);
    h += row(t('sum.reputation'), { text: `${Math.round(data.repEnd)} (${repDelta >= 0 ? '+' : ''}${repDelta})`, color: repColor });
    if (data.spoiled) h += row(t('sum.spoiled'), { text: `${data.spoiled} (${money(data.spoiledCost)})`, color: '#ff7b6b' });
    if (data.stolen) h += row(t('sum.stolen'), { text: money(data.stolen), color: '#ff7b6b' });
    if (data.caught) h += row(t('sum.caught'), data.caught);
    if (data.spillsCleaned) h += row(t('sum.spills'), data.spillsCleaned);
    h += row(t('sum.cash'), { text: money(data.cash), cls: 'money' });
    if (data.quit && data.quit.length) {
      h += row(t('sum.quit'), data.quit.map(r => t('staff.' + r)).join(', '), 'border-color:#ff7b6b');
    }
    if (data.goals && data.goals.length) {
      h += `<h2>${t('goal.title')}</h2>`;
      h += data.goals.map(o => `<div class="stat"><span>${o.done ? '✅' : '❌'} ${objectiveText(this.game, o)}</span><b class="money">${o.done ? '+$' + o.reward : '—'}</b></div>`).join('');
    }
    el.summaryBody.innerHTML = h;
    this.ui.show('summary');
  }

  nextDay() {
    this.game.nextDay();
  }
}

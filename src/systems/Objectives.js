import { pick, rounded } from '../utils/math.js';
import { changeRep } from './Reputation.js';
import { t } from '../i18n/i18n.js';

// Each goal tracks one of today's stats (state.dayStats) against a target.
const TEMPLATES = {
  serve:   { stat: 'happy',    target: d => Math.min(15, 4 + d) },
  revenue: { stat: 'revenue',  target: d => Math.min(250, 30 + d * 12) },
  stock:   { stat: 'stocked',  target: d => Math.min(40, 10 + d * 2) },
  recycle: { stat: 'recycled', target: d => Math.min(5, 2 + Math.floor(d / 3)) }
};

const REP_REWARD = 2;

export function generateObjectives(game) {
  const day = game.state.day;
  const types = Object.keys(TEMPLATES);
  const chosen = [];
  while (chosen.length < 3) {
    const k = pick(types);
    if (!chosen.includes(k)) chosen.push(k);
  }
  game.state.objectives = chosen.map(type => ({
    type,
    target: TEMPLATES[type].target(day),
    reward: Math.min(80, 20 + day * 5),
    done: false
  }));
}

const progress = (game, o) => game.runtime.stats[TEMPLATES[o.type].stat] || 0;

export function objectiveText(game, o) {
  const cur = Math.min(progress(game, o), o.target);
  const fmt = v => (o.type === 'revenue' ? '$' + Math.floor(v) : v);
  // <bdi dir=ltr> keeps "$37/$42" in order inside Arabic text.
  return t('goal.' + o.type, { target: `<bdi dir="ltr">${fmt(o.target)}</bdi>` })
    + ` <bdi dir="ltr">(${fmt(cur)}/${fmt(o.target)})</bdi>`;
}

export function checkObjectives(game) {
  const list = game.state.objectives;
  if (!list) return;
  for (const o of list) {
    if (o.done || progress(game, o) < o.target) continue;
    o.done = true;
    game.state.cash = rounded(game.state.cash + o.reward);
    changeRep(game, REP_REWARD);
    game.audio.play('goal');
    game.ui.toast(t('toast.goalDone', { reward: o.reward }));
    game.ui.updateHUD();
    game.save();
  }
}

export function renderObjectives(game) {
  const list = game.state.objectives || [];
  return list.map(o =>
    `<div class="goal${o.done ? ' done' : ''}">${o.done ? '✅' : '⬜'} ${objectiveText(game, o)} <bdi class="money" dir="ltr">+$${o.reward}</bdi></div>`
  ).join('');
}

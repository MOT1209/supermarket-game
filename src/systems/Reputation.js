import { clamp } from '../utils/math.js';
import { demandFactor } from '../data/products.js';

export const BASE_SPAWN_RATE = 0.13; // shoppers per second at 50 reputation, default markup

export function changeRep(game, delta) {
  const before = game.state.reputation;
  game.state.reputation = clamp(Math.round((before + delta) * 10) / 10, 0, 100);
  if (game.state.reputation !== before) game.ui.updateHUD();
}

// Reputation 0 -> 0.4x shoppers, 50 -> 1x, 100 -> 1.6x. Markup scales it further.
export function spawnRate(game) {
  const rep = game.state.reputation;
  return BASE_SPAWN_RATE * (0.4 + rep / 100 * 1.2) * demandFactor(game.state.markup);
}

export function reputationLabel(rep) {
  if (rep >= 80) return 'rep.excellent';
  if (rep >= 60) return 'rep.good';
  if (rep >= 40) return 'rep.ok';
  if (rep >= 20) return 'rep.poor';
  return 'rep.bad';
}

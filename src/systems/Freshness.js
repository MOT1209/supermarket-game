import { PRODUCTS } from '../data/products.js';
import { rounded } from '../utils/math.js';
import { refreshShelfVisual } from '../world/ShelfFactory.js';
import { t, productName } from '../i18n/i18n.js';

// Cold products kept on a regular (non-fridge) shelf lose one item this often.
export const SPOIL_SECONDS = 45;
const WARN_COOLDOWN = 25;
let warnTimer = 0;

export const needsFridge = sh => PRODUCTS[sh.productId].cold && !sh.fridge;

export function updateFreshness(game, dt) {
  warnTimer = Math.max(0, warnTimer - dt);
  for (const sh of game.runtime.shelves) {
    if (!needsFridge(sh) || sh.stock <= 0) { sh.spoilTimer = 0; continue; }
    sh.spoilTimer = (sh.spoilTimer || 0) + dt;
    if (sh.spoilTimer < SPOIL_SECONDS) continue;
    sh.spoilTimer = 0;
    sh.stock--;
    const st = game.runtime.stats;
    st.spoiled++;
    st.spoiledCost = rounded(st.spoiledCost + game.state.prices[sh.productId]);
    refreshShelfVisual(sh.spot, sh.group, sh, game);
    game.syncShelfData();
    if (warnTimer <= 0) {
      warnTimer = WARN_COOLDOWN;
      game.audio.play('error');
      game.ui.toast(t('toast.spoiled', { name: productName(sh.productId) }));
    }
  }
}

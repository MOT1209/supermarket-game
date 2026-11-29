import { PRODUCTS } from '../data/products.js';
import { money } from '../utils/math.js';
import { formatRemaining, orderAvailability, orderBonus } from '../systems/OnlineOrders.js';

const productName = (pid) => PRODUCTS[pid]?.name || pid;

export function renderOnlineTab(game) {
  const orders = game.state.onlineOrders || { available: [], history: [] };
  const active = orders.active;
  const clock = Number(game.state.clock) || 0;
  let html = `<h2>🛒 Online Orders</h2><p class="small">Accepting an order reserves its products immediately. Pack it at the table near the register, then hand it over at the green Online Pickup point outside.</p>`;

  if (active) {
    const bonus = orderBonus(active, clock);
    const items = active.items
      .map((item) => {
        const state = active.packed ? 'packed' : 'reserved';
        return `<li>${productName(item.productId)} × ${item.qty} <span class="small">— ${state}</span></li>`;
      })
      .join('');
    html += `<div class="tile" style="border-color:#7dff9a">
      <h3>Active order #${active.id} — ${active.customer}</h3>
      <div class="stat"><span>Status</span><b>${active.packed ? '✅ Packed — ready for pickup' : '📦 Reserved — pack at the table'}</b></div>
      <div class="small">Due in ${formatRemaining(active.deadline - clock)} · Reward ${money(active.reward + bonus)}${bonus ? ` (includes ${money(bonus)} fast bonus)` : ''}</div>
      <ul class="order-items">${items}</ul>
      <div class="small">${active.packed ? 'Take the package to Online Pickup outside.' : 'Go to the packing table near the register and press E.'}</div>
      <button class="btn gray" data-order-cancel="${active.id}" style="margin-top:8px">Cancel order</button>
    </div>`;
  }

  html += '<h2>Available orders</h2>';
  if (!orders.available?.length) {
    html +=
      '<p class="small">No orders left today. New orders arrive at the start of each day.</p>';
  } else {
    html += '<div class="grid">';
    for (const order of orders.available) {
      const check = orderAvailability(game, order);
      const items = order.items
        .map((item) => `<li>${productName(item.productId)} × ${item.qty}</li>`)
        .join('');
      const missing = check.missing
        .map((item) => `${productName(item.productId)} (${item.have}/${item.qty})`)
        .join(', ');
      const disabled = !check.ok || !!active;
      html += `<div class="tile">
        <h3>#${order.id} · ${order.customer}</h3>
        <div class="small">Due in ${formatRemaining(order.deadline - clock)} · Reward ${money(order.reward)} <span class="down">+${money(order.bonus)} fast</span></div>
        <ul class="order-items">${items}</ul>
        ${missing ? `<div class="small up">Missing: ${missing}</div>` : ''}
        ${active ? '<div class="small">Finish the active order first.</div>' : ''}
        <button class="btn" data-order-accept="${order.id}" ${disabled ? 'disabled' : ''} style="margin-top:8px">Accept & reserve</button>
      </div>`;
    }
    html += '</div>';
  }

  html += '<h2>Recent online orders</h2>';
  if (!orders.history?.length) {
    html += '<p class="small">Completed and failed orders will appear here.</p>';
  } else {
    for (const entry of orders.history.slice(0, 5)) {
      const tone = entry.status === 'completed' ? 'down' : 'up';
      html += `<div class="stat"><span>#${entry.id} ${entry.customer} · ${entry.items.length} product${entry.items.length === 1 ? '' : 's'}</span><b class="${tone}">${entry.status}${entry.status === 'completed' ? ` · ${money(entry.total)}` : ''}</b></div>`;
    }
  }
  return html;
}

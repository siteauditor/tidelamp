// The floating market: five cards on a plank with their prices stamped below, two keepsakes, and the card
// cutter whose price rises with each use. Mouse: click to buy. Keyboard: 1-5 cards, 6-7 keepsakes, R the
// cutter, Enter to sail on. Things the keeper cannot afford stay legible but say why.

import { getCardDef } from '../data/cardLibrary.js';
import { getKeepsakeDef } from '../data/keepsakes.js';
import { purchaseBlocker } from '../run/shop.js';
import { routeAhead } from '../run/seaChartGenerator.js';
import { createCardElement } from './cardView.js';
import { icon } from './inkIcons.js';
import { keepsakeGlyph, topBarMarkup } from './topBar.js';

function priceTag(price, blocker, key) {
  const state = blocker === 'Sold' ? ' is-sold' : blocker ? ' is-short' : '';
  return `<span class="price-tag inked${state}"${blocker && blocker !== 'Sold' ? ` data-tip="blocked:${blocker}"` : ''}>`
    + `${blocker === 'Sold' ? 'Sold' : `${icon('pearls')}<b>${price}</b>`}<span class="key">${key}</span></span>`;
}

/** Mount the market for the app's run. Returns the view with its key handler. */
export function mountMarket(app) {
  const run = app.run;
  const shop = run.shop;
  const root = document.createElement('div');
  root.className = 'screen market-screen';
  const cards = shop.cards.map((item, index) => {
    const blocker = purchaseBlocker(run, 'card', index);
    return `<div class="stall${item.sold ? ' is-sold' : ''}" data-buy="card" data-index="${index}" role="button" tabindex="0" aria-label="Buy ${getCardDef(item.id).name} for ${item.price} pearls">`
      + `<div class="slot"></div>${priceTag(item.price, blocker, index + 1)}</div>`;
  }).join('');
  const keepsakes = shop.keepsakes.map((item, index) => {
    const def = getKeepsakeDef(item.id);
    const blocker = purchaseBlocker(run, 'keepsake', index);
    return `<button class="ware paper inked" data-buy="keepsake" data-index="${index}" data-tip="keepsake:${item.id}"${item.sold ? ' disabled' : ''}>`
      + `<span class="keepsake inked">${icon(keepsakeGlyph(item.id))}</span><span class="ware-text"><b>${def.name}</b><span>${def.text}</span></span>`
      + `${priceTag(item.price, blocker, index + 6)}</button>`;
  }).join('');
  const cutter = purchaseBlocker(run, 'removal');
  root.innerHTML = topBarMarkup(run, routeAhead(run.chart, run.position), { tabs: ['deck', 'pause'] })
    + '<h2 class="screen-title market-title">Floating market</h2>'
    + '<p class="screen-sub market-sub">Rafts lashed together, lit by your lantern. Everything is for sale, for pearls.</p>'
    + `<div class="stalls">${cards}</div>`
    + `<div class="wares">${keepsakes}`
    + `<button class="ware paper inked cutter" data-buy="removal"${shop.removed ? ' disabled' : ''}>`
    + `<span class="keepsake inked">${icon('discard')}</span><span class="ware-text"><b>Card cutter</b><span>Remove one card from your deck for good. The price rises each time.</span></span>`
    + `${priceTag(shop.removePrice, cutter, 'R')}</button></div>`
    + '<div class="footer"><button class="tab accent big" data-do="leave"><span>Sail on</span><span class="key">Enter</span></button></div>';
  root.querySelectorAll('.stall').forEach((stall, index) => {
    const card = createCardElement(getCardDef(shop.cards[index].id));
    card.classList.add('static');
    stall.querySelector('.slot').appendChild(card);
  });
  app.stage.appendChild(root);
  const buy = (kind, index) => {
    if (kind === 'removal') {
      if (!purchaseBlocker(app.run, 'removal')) app.act({ type: 'buyRemoval' });
      return;
    }
    if (purchaseBlocker(app.run, kind, index)) { app.sound('deny'); return; }
    app.sound('pearls');
    app.act({ type: kind === 'card' ? 'buyCard' : 'buyKeepsake', index });
  };
  root.addEventListener('click', (event) => {
    const target = event.target.closest('[data-buy]');
    if (target && !target.disabled) buy(target.dataset.buy, Number(target.dataset.index ?? 0));
    if (event.target.closest('[data-do="leave"]')) app.act({ type: 'leave' });
    const tab = event.target.closest('[data-action]');
    if (tab) app.command(tab.dataset.action);
  });
  return {
    root,
    onKey(key) {
      if (/^[1-5]$/.test(key)) { buy('card', Number(key) - 1); return true; }
      if (key === '6' || key === '7') { buy('keepsake', Number(key) - 6); return true; }
      if (key === 'r' || key === 'R') { buy('removal'); return true; }
      if (key === 'Enter') { app.act({ type: 'leave' }); return true; }
      return false;
    },
  };
}

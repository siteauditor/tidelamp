// The deck viewer: the run's deck (or one combat pile) laid out as cards, identical cards stacked with a count.
// In pick mode (rest site upgrade) a click or a number picks the card and shows its upgraded face.

import { canUpgrade, getCardDef } from '../data/cardLibrary.js';
import { createCardElement, updateCardElement } from './cardView.js';
import { icon } from './inkIcons.js';

const PILE_TITLES = { deck: 'Your deck', draw: 'Draw pile (shown sorted)', discard: 'Discard pile', exhaust: 'Ash' };

/**
 * Open the viewer over the current screen. `options.pile` names a combat pile; `options.pick` 'upgrade' lets
 * the keeper choose a card to upgrade. Returns an overlay with a key handler and close().
 */
export function openDeckViewer(app, options = {}) {
  const run = app.run;
  let entries;
  if (options.pile) {
    const combat = run.combat;
    entries = combat.zones[options.pile].map((uid) => ({ id: combat.cards[uid].id, up: combat.cards[uid].up, index: -1 }));
  } else {
    entries = run.deck.map((card, index) => ({ ...card, index }));
  }
  const picking = options.pick === 'upgrade';
  if (picking) entries = entries.filter((entry) => !entry.up && canUpgrade(entry.id));
  const groups = [];
  for (const entry of entries) {
    const found = !picking && groups.find((group) => group.id === entry.id && group.up === entry.up);
    if (found) found.count += 1;
    else groups.push({ ...entry, count: 1 });
  }
  groups.sort((a, b) => (options.pile === 'draw' || !options.pile ? a.id.localeCompare(b.id) : 0));
  const overlay = document.createElement('div');
  overlay.className = 'deck-viewer';
  const title = picking ? 'Trim the wick: choose a card to upgrade' : PILE_TITLES[options.pile ?? 'deck'];
  overlay.innerHTML = `<h2 class="screen-title">${title}</h2><p class="screen-sub">${entries.length} card${entries.length === 1 ? '' : 's'}</p>`
    + `<button class="tab close" data-close>${icon('pause')}Close<span class="key">Esc</span></button><div class="grid"></div>`;
  const grid = overlay.querySelector('.grid');
  groups.forEach((group, position) => {
    const cell = document.createElement('div');
    cell.className = 'cell';
    cell.dataset.position = String(position);
    const card = createCardElement(getCardDef(group.id, group.up));
    card.classList.add('static');
    cell.appendChild(card);
    if (group.count > 1) cell.insertAdjacentHTML('beforeend', `<span class="copies">×${group.count}</span>`);
    if (picking) {
      cell.style.cursor = 'pointer';
      cell.addEventListener('pointerenter', () => updateCardElement(card, getCardDef(group.id, true)));
      cell.addEventListener('pointerleave', () => updateCardElement(card, getCardDef(group.id, false)));
    }
    grid.appendChild(cell);
  });
  app.stage.appendChild(overlay);
  const close = () => { overlay.remove(); app.overlay = null; };
  const pick = (position) => {
    const group = groups[position];
    if (!group) return;
    close();
    app.act({ type: 'restUpgrade', index: group.index });
  };
  overlay.addEventListener('click', (event) => {
    if (event.target.closest('[data-close]')) { close(); return; }
    const cell = event.target.closest('.cell');
    if (cell && picking) pick(Number(cell.dataset.position));
  });
  const view = {
    root: overlay,
    close,
    onKey(key) {
      if (key === 'Escape' || key === 'd' || key === 'D') { close(); return true; }
      if (picking && /^[1-9]$/.test(key)) { pick(Number(key) - 1); return true; }
      return true;
    },
  };
  app.overlay = view;
  return view;
}

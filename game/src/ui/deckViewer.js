// The deck viewer: the run's deck (or one combat pile) as a centred grid of cards at 0.85 scale, grouped by
// type under small headings, identical cards stacked with a count; it scrolls when the deck outgrows it.
// In pick mode a click or a number picks a card: to upgrade (rest site, events; hovering shows the upgraded
// face) or to remove (the market's cutter, events), in name order. An event's pick cannot be put off.

import { canUpgrade, getCardDef } from '../data/cardLibrary.js';
import { createCardElement, updateCardElement } from './cardView.js';
import { icon } from './inkIcons.js';

/**
 * Open the viewer over the current screen. `options.pile` names a combat pile; `options.pick` ('upgrade' or
 * 'remove') lets the keeper choose a card, for `options.source` ('rest', 'shop' or 'event'). Returns an
 * overlay with a key handler and close().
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
  const picking = Boolean(options.pick);
  const upgrading = options.pick === 'upgrade';
  const locked = options.source === 'event';
  if (upgrading) entries = entries.filter((entry) => !entry.up && canUpgrade(entry.id));
  const groups = [];
  for (const entry of entries) {
    const found = !picking && groups.find((group) => group.id === entry.id && group.up === entry.up);
    if (found) found.count += 1;
    else groups.push({ ...entry, count: 1 });
  }
  groups.sort((a, b) => (options.pile === 'draw' || !options.pile ? a.id.localeCompare(b.id) : 0));
  // Just looking: group by type (stable, so each type keeps the order above). Picking keeps name order.
  if (!picking) groups.sort((a, b) => TYPE_ORDER.indexOf(getCardDef(a.id).type) - TYPE_ORDER.indexOf(getCardDef(b.id).type));
  const overlay = document.createElement('div');
  overlay.className = 'deck-viewer';
  const title = picking ? PICK_TITLES[options.pick] : PILE_TITLES[options.pile ?? 'deck'];
  overlay.innerHTML = `<h2 class="screen-title">${title}</h2><p class="screen-sub">${entries.length} card${entries.length === 1 ? '' : 's'}${picking ? ' · click a card or press its number' : ''}</p>`
    + (locked ? '' : `<button class="tab close" data-close>${icon('pause')}${picking ? 'Not now' : 'Close'}<span class="key">Esc</span></button>`)
    + '<div class="grid"></div>';
  const grid = overlay.querySelector('.grid');
  const columns = COLUMNS;
  let heading = null;
  groups.forEach((group, position) => {
    const type = getCardDef(group.id).type;
    if (!picking && type !== heading) {
      heading = type;
      const copies = groups.filter((other) => getCardDef(other.id).type === type).reduce((sum, other) => sum + other.count, 0);
      grid.insertAdjacentHTML('beforeend', `<h3 class="type-heading ${type}"><span>${TYPE_WORDS[type]}</span><span class="count">${copies}</span></h3>`);
    }
    const cell = document.createElement('div');
    cell.className = `cell${group.count > 1 ? ' is-stack' : ''}`;
    cell.dataset.position = String(position);
    const card = createCardElement(getCardDef(group.id, group.up));
    card.classList.add('static');
    cell.appendChild(card);
    if (group.count > 1) cell.insertAdjacentHTML('beforeend', `<span class="copies">×${group.count}</span>`);
    if (picking) {
      cell.classList.add('is-pickable');
      if (position < 9) cell.insertAdjacentHTML('beforeend', `<span class="pick-key key">${position + 1}</span>`);
    }
    if (upgrading) {
      cell.addEventListener('pointerenter', () => updateCardElement(card, getCardDef(group.id, true)));
      cell.addEventListener('pointerleave', () => updateCardElement(card, getCardDef(group.id, false)));
    }
    grid.appendChild(cell);
  });
  app.stage.appendChild(overlay);
  app.stage.classList.add('is-viewing');
  let focus = -1;
  const close = () => { overlay.remove(); app.overlay = null; app.stage.classList.remove('is-viewing'); };
  const dismiss = () => {
    if (locked) return;
    close();
    if (picking && options.source === 'shop') app.act({ type: 'cancelPick' });
  };
  const pick = (position) => {
    const group = groups[position];
    if (!group) return;
    close();
    if (options.source === 'rest' || !options.source) app.act({ type: 'restUpgrade', index: group.index });
    else app.act({ type: 'pickCard', index: group.index });
  };
  overlay.addEventListener('click', (event) => {
    if (event.target.closest('[data-close]')) { dismiss(); return; }
    const cell = event.target.closest('.cell');
    if (cell && picking) pick(Number(cell.dataset.position));
  });
  const view = {
    root: overlay,
    close,
    onKey(key) {
      if (key === 'Escape' || ((key === 'd' || key === 'D') && !picking)) { dismiss(); return true; }
      if (!picking) return true;
      if (/^[1-9]$/.test(key)) { pick(Number(key) - 1); return true; }
      const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns, Tab: 1 }[key];
      if (step) {
        focus = Math.max(0, Math.min(groups.length - 1, focus + step));
        grid.querySelectorAll('.cell').forEach((cell, position) => cell.classList.toggle('is-focus', position === focus));
        grid.querySelector('.cell.is-focus')?.scrollIntoView({ block: 'nearest' });
        return true;
      }
      if ((key === 'Enter' || key === ' ') && focus >= 0) { pick(focus); return true; }
      return true;
    },
  };
  app.overlay = view;
  return view;
}

const PICK_TITLES = {
  upgrade: 'Trim the wick: choose a card to upgrade',
  remove: 'Choose a card to remove from your deck',
};
const PILE_TITLES = { deck: 'Your deck', draw: 'Draw pile (shown sorted)', discard: 'Discard pile', exhaust: 'Ash' };
/** Cells per row at 0.85 scale. */
const COLUMNS = 6;
/** Types in the order they are grouped, and their headings. */
const TYPE_ORDER = ['attack', 'skill', 'power', 'junk'];
const TYPE_WORDS = { attack: 'Attacks', skill: 'Skills', power: 'Powers', junk: 'Flotsam' };

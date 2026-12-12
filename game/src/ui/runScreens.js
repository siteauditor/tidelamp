// The screens between fights: the title plate, the spoils of a room (one card of three, pearls, keepsakes),
// the rest site's two choices, and the run summary. Each mounts into the stage and returns a key handler.

import { getCardDef } from '../data/cardLibrary.js';
import { getKeepsakeDef } from '../data/keepsakes.js';
import { restHealAmount, upgradableIndexes } from '../run/restSite.js';
import { routeAhead } from '../run/seaChartGenerator.js';
import { createCardElement } from './cardView.js';
import { figureMarkup } from './enemyArt.js';
import { icon } from './inkIcons.js';
import { keepsakeGlyph, keepsakeTokenMarkup, topBarMarkup } from './topBar.js';

function screen(app, className, html) {
  const root = document.createElement('div');
  root.className = `screen ${className}`;
  root.innerHTML = html;
  app.stage.appendChild(root);
  return root;
}

/** The title plate: new run, continue, settings. */
export function mountTitle(app) {
  const saved = app.hasSave();
  const root = screen(app, 'title-screen', `<h1 class="logo display">Tide<span>lamp</span></h1>`
    + '<p class="tagline">Row the last lantern across the drowned isles. Play with the tide, and relight the Far Beacon.</p>'
    + '<div class="menu">'
    + `<button class="tab big accent" data-go="new"><span>New run</span><span class="key">N</span></button>`
    + `<button class="tab big" data-go="continue"${saved ? '' : ' disabled'}><span>Continue</span><span class="key">C</span></button>`
    + `<button class="tab big" data-go="settings"><span>Settings</span><span class="key">S</span></button></div>`
    + `<div class="hero">${figureMarkup('keeper', 'amber')}</div>`
    + `<p class="seed-line label">60 cards · 18 keepsakes · 19 foes · 3 acts</p>`);
  const go = (what) => {
    if (what === 'new') app.newRun();
    else if (what === 'continue' && saved) app.continueRun();
    else if (what === 'settings') app.command('settings');
  };
  root.addEventListener('click', (event) => { const button = event.target.closest('[data-go]'); if (button && !button.disabled) go(button.dataset.go); });
  return { root, onKey(key) { const map = { n: 'new', N: 'new', c: 'continue', C: 'continue', s: 'settings', S: 'settings', Enter: 'new' }; if (map[key]) { go(map[key]); return true; } return false; } };
}

const SPOILS_TITLES = { treasure: 'A wreck gives up its hold', boss: 'The beacon rock is clear', elite: 'The deep one sinks', event: 'The hold is yours' };

/**
 * Spoils after a room: pick one card of three (or skip), take pearls and a keepsake (a choice of three after a
 * boss), then sail on. Leaving a boss's spoils untaken asks first.
 */
export function mountSpoils(app) {
  const run = app.run;
  const spoils = run.spoils;
  const title = SPOILS_TITLES[spoils.room] ?? 'Spoils of the crossing';
  const keepsakeKeys = spoils.keepsakes.length > 1 ? ['7', '8', '9'] : ['K'];
  const root = screen(app, 'choice-screen', topBarMarkup(run, routeAhead(run.chart, run.position), { tabs: ['deck', 'pause'] })
    + `<h2 class="screen-title spoils-title">${title}</h2>`
    + '<div class="spoils"></div><div class="choices"></div>'
    + '<div class="footer">'
    + (spoils.cards.length ? '<button class="tab" data-do="skip"><span>Skip the cards</span><span class="key">S</span></button>' : '')
    + '<button class="tab accent big" data-do="leave"><span>Sail on</span><span class="key">Enter</span></button></div>');
  const spoilsRow = root.querySelector('.spoils');
  const renderSpoils = () => {
    const taken = app.run.spoils?.taken ?? spoils.taken;
    spoilsRow.innerHTML = (spoils.pearls > 0 ? `<button class="spoil paper inked tab" data-do="pearls" data-tip="pearls"${taken.pearls ? ' disabled' : ''}>${icon('pearls')}${taken.pearls ? 'Taken' : `${spoils.pearls} pearls`}</button>` : '')
      + spoils.keepsakes.map((id, index) => `<button class="spoil paper inked tab" data-do="keepsake" data-index="${index}" data-tip="keepsake:${id}"${taken.keepsake ? ' disabled' : ''}>`
        + `${icon(keepsakeGlyph(id))}${taken.keepsake ? 'Taken' : getKeepsakeDef(id).name}<span class="key">${keepsakeKeys[index]}</span></button>`).join('');
  };
  renderSpoils();
  const choices = root.querySelector('.choices');
  spoils.cards.forEach((id, index) => {
    const slot = document.createElement('div');
    slot.className = 'choice';
    slot.dataset.index = String(index);
    const card = createCardElement(getCardDef(id));
    card.classList.add('static');
    slot.appendChild(card);
    slot.insertAdjacentHTML('beforeend', `<span class="key-label label">Take it · ${index + 1}</span>`);
    choices.appendChild(slot);
  });
  let focus = -1;
  const pickCard = (index) => {
    if (app.run.spoils.taken.card) return;
    app.act({ type: 'takeCard', index });
    choices.querySelectorAll('.choice').forEach((element, position) => { element.style.opacity = position === index ? '1' : '0.25'; });
  };
  const leave = () => {
    const taken = app.run.spoils.taken;
    const untaken = (spoils.cards.length > 0 && !taken.card) || (spoils.keepsakes.length > 0 && !taken.keepsake);
    if (spoils.room === 'boss' && untaken) {
      app.confirm('Leave the boss\'s spoils?', 'A rare card or a keepsake is still on the rock. Once you row on, it stays behind.', 'Leave them', () => app.act({ type: 'leave' }));
      return;
    }
    app.act({ type: 'leave' });
  };
  const doAction = (what, index = 0) => {
    if (what === 'pearls') { app.act({ type: 'takePearls' }); app.sound('pearls'); renderSpoils(); }
    if (what === 'keepsake' && spoils.keepsakes[index] && !app.run.spoils.taken.keepsake) { app.act({ type: 'takeKeepsake', index }); renderSpoils(); }
    if (what === 'skip') { app.act({ type: 'skipCards' }); choices.querySelectorAll('.choice').forEach((element) => { element.style.opacity = '0.25'; }); }
    if (what === 'leave') leave();
  };
  root.addEventListener('click', (event) => {
    const choice = event.target.closest('.choice');
    if (choice) pickCard(Number(choice.dataset.index));
    const button = event.target.closest('[data-do]');
    if (button && !button.disabled) doAction(button.dataset.do, Number(button.dataset.index ?? 0));
    const tab = event.target.closest('[data-action]');
    if (tab) app.command(tab.dataset.action);
  });
  return {
    root,
    onKey(key) {
      const list = [...choices.querySelectorAll('.choice')];
      if (/^[1-3]$/.test(key) && list[Number(key) - 1]) { pickCard(Number(key) - 1); return true; }
      if (key === 'ArrowRight' || key === 'ArrowLeft' || key === 'Tab') {
        if (list.length === 0) return true;
        focus = (focus + (key === 'ArrowLeft' ? -1 : 1) + list.length) % list.length;
        list.forEach((element, position) => element.classList.toggle('is-focus', position === focus));
        return true;
      }
      if (key === ' ' && focus >= 0) { pickCard(focus); return true; }
      if (key === 'k' || key === 'K') { doAction('keepsake', 0); return true; }
      if (/^[7-9]$/.test(key) && spoils.keepsakes.length > 1) { doAction('keepsake', Number(key) - 7); return true; }
      if (key === 'p' || key === 'P') { doAction('pearls'); return true; }
      if (key === 's' || key === 'S') { doAction('skip'); return true; }
      if (key === 'Enter') { doAction('leave'); return true; }
      return false;
    },
  };
}

/** The rest site: mend, or trim the wick (upgrade a card chosen in the deck viewer). */
export function mountRest(app) {
  const run = app.run;
  const heal = Math.min(run.maxHp - run.hp, restHealAmount(run));
  const upgradable = upgradableIndexes(run).length > 0;
  const root = screen(app, 'rest-screen', topBarMarkup(run, routeAhead(run.chart, run.position), { tabs: ['deck', 'pause'] })
    + '<h2 class="screen-title" style="top:80px">A quiet island</h2><p class="screen-sub" style="top:144px">The fire is lit. There is time for one thing before the tide turns.</p>'
    + '<div class="options">'
    + `<button class="rest-option paper inked" data-do="heal">${icon('rest')}<h3>Mend</h3><p>Heal ${heal} HP (30% of your maximum).</p><span class="key label">Press 1</span></button>`
    + `<button class="rest-option paper inked" data-do="upgrade"${upgradable ? '' : ' disabled'}>${icon('lantern')}<h3>Trim the wick</h3><p>Upgrade one card in your deck for good.</p><span class="key label">Press 2</span></button>`
    + '</div>');
  const doAction = (what) => {
    if (what === 'heal') app.act({ type: 'restHeal' });
    if (what === 'upgrade' && upgradable) app.openDeck({ pick: 'upgrade' });
  };
  root.addEventListener('click', (event) => {
    const button = event.target.closest('[data-do]');
    if (button && !button.disabled) doAction(button.dataset.do);
    const tab = event.target.closest('[data-action]');
    if (tab) app.command(tab.dataset.action);
  });
  return { root, onKey(key) { if (key === '1') { doAction('heal'); return true; } if (key === '2') { doAction('upgrade'); return true; } return false; } };
}

/** The end of a run: won or lost, with the numbers of the crossing. */
export function mountSummary(app) {
  const run = app.run;
  const won = run.phase === 'victory';
  const stats = run.stats;
  const root = screen(app, 'summary-screen', `<div class="sheet log-sheet ${won ? 'won' : 'lost'}"><span class="label">${won ? 'The Far Beacon burns again' : 'The lantern went out'}</span>`
    + `<h2>${won ? 'Victory' : `Lost in act ${run.act}, floor ${run.floor}`}</h2>`
    + `<p>${won ? 'The Undertow sank back into the Deep, and the Far Beacon is lit for the first time in a hundred years.' : 'The Murk closes over the boat. Another keeper will take up the lamp.'}</p>`
    + '<dl class="stats">'
    + `<div><dt>Islands</dt><dd>${stats.floors}</dd></div><div><dt>Fights won</dt><dd>${stats.fights}</dd></div>`
    + `<div><dt>Damage dealt</dt><dd>${stats.damageDealt}</dd></div><div><dt>Cards played</dt><dd>${stats.cardsPlayed}</dd></div>`
    + `<div><dt>Turns</dt><dd>${stats.turns}</dd></div><div><dt>Keepsakes</dt><dd>${run.keepsakes.length}</dd></div>`
    + `<div><dt>Cards in deck</dt><dd>${run.deck.length}</dd></div><div><dt>Seed</dt><dd>${run.seedLabel}</dd></div></dl>`
    + `<div class="summary-keepsakes">${run.keepsakes.map((id) => keepsakeTokenMarkup(id, run.usedOnce.includes(id))).join('')}</div>`
    + '<h3 class="deck-heading">The deck that crossed</h3><div class="thumbs"></div>'
    + '<div class="actions"><button class="tab accent big" data-do="new"><span>New run</span><span class="key">N</span></button>'
    + '<button class="tab big" data-do="title"><span>Title</span><span class="key">T</span></button></div></div>');
  // Deck thumbnails: one small card per kind, by type then name, with a count for copies.
  const kinds = [];
  for (const card of run.deck) {
    const found = kinds.find((kind) => kind.id === card.id && kind.up === card.up);
    if (found) found.count += 1;
    else kinds.push({ ...card, count: 1, def: getCardDef(card.id, card.up) });
  }
  const typeOrder = ['attack', 'skill', 'power', 'junk'];
  kinds.sort((a, b) => typeOrder.indexOf(a.def.type) - typeOrder.indexOf(b.def.type) || a.def.name.localeCompare(b.def.name));
  const thumbs = root.querySelector('.thumbs');
  for (const kind of kinds) {
    const cell = document.createElement('div');
    cell.className = 'thumb';
    const card = createCardElement(kind.def);
    card.classList.add('static');
    cell.appendChild(card);
    if (kind.count > 1) cell.insertAdjacentHTML('beforeend', `<span class="copies">×${kind.count}</span>`);
    thumbs.appendChild(cell);
  }
  root.addEventListener('click', (event) => {
    const button = event.target.closest('[data-do]');
    if (button?.dataset.do === 'new') app.newRun();
    if (button?.dataset.do === 'title') app.showTitle();
  });
  return { root, onKey(key) { if (key === 'n' || key === 'N' || key === 'Enter') { app.newRun(); return true; } if (key === 't' || key === 'T') { app.showTitle(); return true; } return false; } };
}

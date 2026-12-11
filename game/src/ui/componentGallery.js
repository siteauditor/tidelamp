// ?gallery: every component in every state on one 1280x800 sheet, for review before and after style changes.
// Cards of each type and rarity (base, upgraded, dimmed, moored), every intent flag, every status chip,
// tab buttons in all five states, piles, the energy lantern, the tide gauge both ways, plates, figures,
// keepsake tokens, a tooltip and the icon family.

import { getCardDef } from '../data/cardLibrary.js';
import { KEEPSAKE_IDS } from '../data/keepsakes.js';
import { ENEMY_IDS, getEnemyDef } from '../data/enemyRoster.js';
import { STATUS_IDS } from '../data/statusRules.js';
import { createCardElement } from './cardView.js';
import { intentFlagMarkup } from './intentFlag.js';
import { GLYPH_NAMES, icon } from './inkIcons.js';
import { figureMarkup, figureSpot } from './enemyArt.js';
import { powerTokensMarkup, updatePlate, updateStatusRow } from './enemyView.js';
import { tideGaugeMarkup, energyLanternMarkup } from './tideGauge.js';
import { keepsakeTokenMarkup } from './topBar.js';

const SAMPLE_CARDS = [
  ['crestbreaker', false, {}], ['shellGuard', false, {}], ['moonpull', false, {}], ['kingTide', false, {}],
  ['ripCurrent', true, { up: true }], ['flareShot', false, { dim: true }], ['lowWater', false, { moored: true }], ['barnacleCrust', false, {}],
];

const SAMPLE_INTENTS = [
  { kinds: ['attack'], damage: 12, hits: 1, next: null },
  { kinds: ['attack'], damage: 5, hits: 3, next: null },
  { kinds: ['guard'], damage: null, hits: 1, next: null },
  { kinds: ['buff'], damage: null, hits: 1, next: null },
  { kinds: ['debuff'], damage: null, hits: 1, next: null },
  { kinds: ['summon'], damage: null, hits: 1, next: null },
  { kinds: ['charging'], damage: null, hits: 1, next: { damage: 30, hits: 1 } },
  { kinds: ['attack', 'debuff'], damage: 7, hits: 1, next: null },
];

/** Render the gallery sheet into the stage. */
/** ?figures: every enemy figure and the keeper on the table at plate size, named, for reviewing the cast together. */
export function renderFigureSheet(stage) {
  stage.innerHTML = '';
  const sheet = document.createElement('div');
  sheet.className = 'screen figure-sheet';
  const cells = ENEMY_IDS.map((id) => {
    const def = getEnemyDef(id);
    return `<figure>${figureMarkup(id, figureSpot(id))}<figcaption><span class="label">Act ${def.act} · ${def.tier}</span>${def.name}</figcaption></figure>`;
  });
  cells.push(`<figure>${figureMarkup('keeper', 'amber')}<figcaption><span class="label">You</span>The keeper</figcaption></figure>`);
  sheet.innerHTML = `<div class="figure-grid">${cells.join('')}</div>`;
  stage.appendChild(sheet);
}

export function renderComponentGallery(stage) {
  stage.innerHTML = '';
  const sheet = document.createElement('div');
  sheet.className = 'screen gallery';
  stage.appendChild(sheet);

  const cardRow = document.createElement('div');
  cardRow.className = 'gallery-cards';
  sheet.appendChild(cardRow);
  for (const [id, up, flags] of SAMPLE_CARDS) {
    const def = getCardDef(id, up);
    const numbers = id === 'crestbreaker' ? { shown: { n0: 10, n1: 8 }, base: { n0: 7, n1: 5 } } : id === 'ripCurrent' ? { shown: { n0: 3, h0: 2, n1: 3 }, base: { n0: 4, h0: 2, n1: 4 } } : null;
    const card = createCardElement(def, { numbers, tides: { high: true, low: false } });
    card.classList.add('static');
    if (flags.dim) card.classList.add('is-dim');
    if (flags.moored) {
      card.classList.add('is-moored');
      card.insertAdjacentHTML('beforeend', `<span class="moor-tag">${icon('anchor')}Moored</span>`);
    }
    const slot = document.createElement('div');
    slot.className = 'gallery-slot';
    slot.appendChild(card);
    cardRow.appendChild(slot);
  }

  const flags = document.createElement('div');
  flags.className = 'gallery-row flags';
  flags.innerHTML = SAMPLE_INTENTS.map(intentFlagMarkup).join('');
  sheet.appendChild(flags);

  const chips = document.createElement('div');
  chips.className = 'gallery-row chips';
  const statuses = Object.fromEntries(STATUS_IDS.map((id, index) => [id, index + 1]));
  chips.innerHTML = '<div class="status-row"></div>'
    + `<div class="keepsake-row">${KEEPSAKE_IDS.map((id) => keepsakeTokenMarkup(id)).join('')}<span class="keepsake pouch inked">+4</span></div>`
    + `<div class="keepsake-row">${powerTokensMarkup([{ id: 'kingTide', up: false }, { id: 'saltmarsh', up: false }, { id: 'saltmarsh', up: false }, { id: 'springMoon', up: true }])}</div>`
    + `<div class="glyph-row">${GLYPH_NAMES.map((name) => icon(name)).join('')}</div>`;
  sheet.appendChild(chips);
  const row = chips.querySelector('.status-row');
  updateStatusRow(row, statuses);

  const buttons = document.createElement('div');
  buttons.className = 'gallery-row buttons';
  buttons.innerHTML = '<button class="tab">Rest <span class="key">R</span></button>'
    + '<button class="tab is-hover" style="transform:translate(-2px,-2px);box-shadow:5px 5px 0 var(--ink)">Hover</button>'
    + '<button class="tab is-pressed">Pressed</button>'
    + '<button class="tab is-focus">Focus</button>'
    + '<button class="tab" disabled>Disabled</button>'
    + '<button class="tab accent big">End turn <span class="key">E</span></button>'
    + `<div class="tooltip paper inked is-shown" style="position:relative"><span class="label">Brine</span><p>Loses <b>3</b> HP at the start of its turn, ignoring <b>Guard</b>, then drops by 1.</p></div>`
    + '<div class="tip-slip paper inked is-shown" style="position:relative;left:0;top:0;width:376px"><span class="label">Moor</span><p>Once a turn, moor a card to keep it in hand for the next turn.</p><button class="tab">Got it<span class="key">G</span></button></div>';
  sheet.appendChild(buttons);

  const table = document.createElement('div');
  table.className = 'gallery-row table';
  table.innerHTML = `<div class="g-gauges">${tideGaugeMarkup('high', 'low', 0)}${tideGaugeMarkup('low', 'high', 1)}</div>`
    + `<div class="g-lantern">${energyLanternMarkup(2, 3)}</div>`
    + `<div class="g-plate"><div class="plate paper inked"><div class="title"><span class="name">Kelp Strangler</span><span class="traits"></span></div><div class="hp-row"><span class="guard-chip">${icon('shell')}<b></b></span><div class="hp-bar"><div class="fill"></div><div class="preview"></div><div class="number"></div></div></div><span class="lethal-tag">${icon('skull')}Lethal</span><div class="status-row"></div></div></div>`
    + `<div class="g-figures">${['wreckCrab', 'gullWraith', 'kelpStrangler', 'brineLeech', 'bellDiver'].map((id) => figureMarkup(id)).join('')}${figureMarkup('keeper', 'amber')}</div>`;
  sheet.appendChild(table);
  updatePlate(table.querySelector('.plate'), { hp: 19, maxHp: 28, guard: 6, statuses: { kindle: 2, brine: 3, soaked: 1, rusted: 0, barnacled: 0, fogbound: 0 } }, ['submerged']);
  const bar = table.querySelector('.hp-bar');
  bar.classList.add('is-previewing');
  bar.querySelector('.preview').style.left = '40%';
  bar.querySelector('.preview').style.width = '28%';
}

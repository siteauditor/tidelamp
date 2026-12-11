// Fighter views: an enemy column (intent flag, paper cut-out figure, plate with name, HP bar and number,
// Guard overlay, tide-trait marks and status chips) and the keeper's boat with its own plate. Elements are
// created once per fighter and updated in place, so bars and chips animate between frames.

import { STATUS_RULES, TRAIT_RULES } from '../data/statusRules.js';
import { getEnemyDef } from '../data/enemyRoster.js';
import { STATUS_GLYPHS, icon } from './inkIcons.js';
import { figureMarkup, figureSpot } from './enemyArt.js';
import { enemyIntentMarkup } from './intentFlag.js';
import { getCardDef } from '../data/cardLibrary.js';
import { cardGlyph } from './cardView.js';

/** Create an enemy column element. */
export function createEnemyElement(enemy) {
  const element = document.createElement('div');
  const boss = getEnemyDef(enemy.id).tier === 'boss';
  element.className = `enemy${boss ? ' boss' : ''}`;
  element.dataset.uid = enemy.uid;
  element.innerHTML = `<div class="intent-slot"></div><div class="figure-slot">${figureMarkup(enemy.id, figureSpot(enemy.id))}</div>${plateMarkup(enemy.name, boss)}`;
  return element;
}

/** Update an enemy column from a frame of its values and the state it lives in. */
export function updateEnemyElement(element, enemy, state) {
  element.classList.toggle('is-dead', !enemy.alive);
  const flag = enemyIntentMarkup(state, enemy);
  const slot = element.querySelector('.intent-slot');
  if (slot.dataset.markup !== flag) {
    slot.innerHTML = flag || '<div class="intent-flag" style="visibility:hidden"></div>';
    slot.dataset.markup = flag;
  }
  element.querySelector('.plate .name').textContent = enemy.name;
  updatePlate(element.querySelector('.plate'), enemy, enemy.traits ?? []);
}

/** Update a plate's HP bar, number, Guard chip, trait marks and status chips. */
export function updatePlate(plate, fighter, traits = []) {
  const ratio = Math.max(0, fighter.hp) / fighter.maxHp;
  plate.querySelector('.hp-bar .fill').style.transform = `scaleX(${ratio})`;
  plate.querySelector('.hp-bar .number').textContent = `${Math.max(0, fighter.hp)}/${fighter.maxHp}`;
  const guard = plate.querySelector('.guard-chip');
  guard.classList.toggle('has-guard', fighter.guard > 0);
  guard.querySelector('b').textContent = fighter.guard > 0 ? String(fighter.guard) : '';
  const traitMarkup = traits.map((trait) => `<span data-tip="trait:${trait}" aria-label="${TRAIT_RULES[trait]?.name ?? trait}">${icon(STATUS_GLYPHS[trait])}</span>`).join('');
  const traitSlot = plate.querySelector('.traits');
  if (traitSlot.innerHTML !== traitMarkup) traitSlot.innerHTML = traitMarkup;
  updateStatusRow(plate.querySelector('.status-row'), fighter.statuses);
}

/** Status chips in a fixed order; a chip whose count rose since the last update pops. */
export function updateStatusRow(row, statuses) {
  const previous = JSON.parse(row.dataset.counts ?? '{}');
  const chips = STATUS_ORDER.filter((id) => statuses[id] > 0).map((id) => {
    const rule = STATUS_RULES[id];
    const fresh = statuses[id] > (previous[id] ?? 0) ? ' is-new' : '';
    return `<span class="status-chip ${rule.kind}${fresh}" data-tip="status:${id}:${statuses[id]}">${icon(STATUS_GLYPHS[id])}<span class="count">${statuses[id]}</span></span>`;
  }).join('');
  if (row.dataset.markup !== chips.replace(/ is-new/g, '')) {
    row.innerHTML = chips;
    row.dataset.markup = chips.replace(/ is-new/g, '');
  }
  row.dataset.counts = JSON.stringify(statuses);
}

/** Create the keeper's boat with its plate. */
export function createKeeperElement() {
  const element = document.createElement('div');
  element.className = 'keeper';
  element.innerHTML = `<div class="power-row" aria-label="Powers in play"></div>${figureMarkup('keeper', 'amber')}${plateMarkup('The keeper')}`;
  return element;
}

/** Update the keeper's plate from the player fighter, and the powers in play (one token per card, ×N for copies). */
export function updateKeeperElement(element, player, powers = []) {
  updatePlate(element.querySelector('.plate'), player, []);
  const markup = powerTokensMarkup(powers);
  const row = element.querySelector('.power-row');
  if (row.innerHTML !== markup) row.innerHTML = markup;
}

/** Power tokens for cards in play ({ id, up }): one per card, its art glyph on amber, ×N for copies. */
export function powerTokensMarkup(powers) {
  const counts = new Map();
  for (const power of powers) {
    const key = `${power.id}:${power.up ? 1 : 0}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts].map(([key, count]) => {
    const [id, up] = key.split(':');
    const def = getCardDef(id, up === '1');
    return `<span class="power-token" data-tip="power:${id}:${up}" aria-label="${def.name}">${cardGlyph(def)}${count > 1 ? `<span class="count">×${count}</span>` : ''}</span>`;
  }).join('');
}

/** Show or clear an attack preview on a plate: the HP the hit would take, and a lethal tag when it kills. */
export function showHpPreview(plate, fighter, hpLoss) {
  const bar = plate.querySelector('.hp-bar');
  const preview = bar.querySelector('.preview');
  if (!hpLoss) {
    bar.classList.remove('is-previewing');
    plate.classList.remove('is-lethal');
    return;
  }
  const after = Math.max(0, fighter.hp - hpLoss);
  preview.style.left = `${(after / fighter.maxHp) * 100}%`;
  preview.style.width = `${((fighter.hp - after) / fighter.maxHp) * 100}%`;
  bar.classList.add('is-previewing');
  plate.classList.toggle('is-lethal', after === 0);
}

/** Plate markup shared by enemies and the keeper. */
function plateMarkup(name, displayName = false) {
  return '<div class="plate paper inked">'
    + `<div class="title"><span class="name${displayName ? ' display' : ''}">${name}</span><span class="traits"></span></div>`
    + `<div class="hp-row"><span class="guard-chip">${icon('shell')}<b></b></span>`
    + '<div class="hp-bar"><div class="fill"></div><div class="preview"></div><div class="number"></div></div></div>'
    + `<span class="lethal-tag">${icon('skull')}Lethal</span>`
    + '<div class="status-row"></div></div>';
}

/** Status chips always appear in this order, so a chip never jumps when another arrives. */
const STATUS_ORDER = ['kindle', 'barnacled', 'brine', 'soaked', 'rusted', 'fogbound'];

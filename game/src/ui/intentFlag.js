// The intent flag: a signal flag above each enemy. Its mark is the intent's glyph in the intent's colour
// (gaff attack, shell guard, flame buff, drop debuff, eggs summon, bell charging); its number is the damage
// the keeper would take per hit through the same damage function the attack resolves with.

import { currentMove, previewIntent } from '../combat/enemyIntents.js';
import { STATUS_RULES } from '../data/statusRules.js';
import { getCardDef } from '../data/cardLibrary.js';
import { INTENT_GLYPHS, icon } from './inkIcons.js';

/** Markup for an intent flag from a preview (see previewIntent); `move` adds a caption naming its effects. */
export function intentFlagMarkup(preview, move = null) {
  const primary = preview.kinds[0];
  let value = '';
  if (preview.damage !== null) value = preview.hits > 1 ? `${preview.damage}<small>×${preview.hits}</small>` : String(preview.damage);
  else if (primary === 'charging' && preview.next) value = `<small>next</small> ${preview.next.damage}`;
  else if (primary === 'guard' && preview.guard > 0) value = String(preview.guard);
  const extras = preview.kinds.slice(1).map((kind) => icon(INTENT_GLYPHS[kind])).join('');
  const caption = move ? effectWords(move) : (preview.caption ?? '');
  return `<div class="intent-flag ${primary}" data-tip="intent"><div class="cloth paper inked">`
    + `<span class="mark">${icon(INTENT_GLYPHS[primary])}</span>`
    + `${value ? `<span class="value">${value}</span>` : ''}`
    + `${extras ? `<span class="extra">${extras}</span>` : ''}`
    + `</div>${caption ? `<span class="caption">${caption}</span>` : ''}</div>`;
}

/** The intent flag for an enemy in a combat state, or empty markup when it shows none. */
export function enemyIntentMarkup(state, enemy) {
  if (!enemy.alive || !enemy.intent) return '';
  return intentFlagMarkup(previewIntent(state, enemy), currentMove(enemy));
}

/** Short words for a move's non-damage effects, such as "Soaked 2 · Fogbound 1", or '' when it only hits or guards. */
export function effectWords(move) {
  const words = [];
  for (const effect of move.fx ?? []) {
    const who = effect.to === 'allies' ? ' all' : '';
    if (effect.op === 'status') words.push(`${STATUS_RULES[effect.status]?.name ?? effect.status} ${effect.n}${who}`);
    else if (effect.op === 'create') words.push(`${effect.count} ${getCardDef(effect.card).name}`);
    else if (effect.op === 'summon') words.push(`Calls ${effect.count}`);
    else if (effect.op === 'heal') words.push(`Heals ${effect.n}${who}`);
    else if (effect.op === 'turnTide') words.push('Turns the tide');
    else if (effect.op === 'lockTide') words.push(`Holds the tide ${effect.n}`);
    else if (effect.op === 'guard' && effect.to === 'allies') words.push(`Guard ${effect.n} all`);
  }
  return words.join(' · ');
}

/** Words for an intent, for tooltips and the screen-reader status line. */
export function describeIntent(preview) {
  const words = {
    attack: 'attack', guard: 'gain Guard', buff: 'strengthen itself', debuff: 'weaken you', summon: 'call for help', charging: 'wind up a heavy blow',
  };
  const parts = preview.kinds.map((kind) => words[kind]);
  let text = `Intends to ${parts.join(' and ')}`;
  if (preview.damage !== null) text += `: ${preview.damage}${preview.hits > 1 ? ` x ${preview.hits}` : ''} damage (you would lose ${preview.hpLoss} HP)`;
  if (preview.next) text += `. Next turn it hits for ${preview.next.damage}${preview.next.hits > 1 ? ` x ${preview.next.hits}` : ''}`;
  if (preview.note) text += ` (${preview.note})`;
  return `${text}.`;
}

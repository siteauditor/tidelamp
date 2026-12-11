// The intent flag: a signal flag above each enemy. Its mark is the intent's glyph in the intent's colour
// (gaff attack, shell guard, flame buff, drop debuff, eggs summon, bell charging); its number is the damage
// the keeper would take per hit through the same damage function the attack resolves with.

import { previewIntent } from '../combat/enemyIntents.js';
import { INTENT_GLYPHS, icon } from './inkIcons.js';

/** Markup for an intent flag from a preview (see previewIntent). */
export function intentFlagMarkup(preview) {
  const primary = preview.kinds[0];
  let value = '';
  if (preview.damage !== null) value = preview.hits > 1 ? `${preview.damage}<small>×${preview.hits}</small>` : String(preview.damage);
  else if (primary === 'charging' && preview.next) value = `<small>next</small> ${preview.next.damage}`;
  else if (primary === 'guard' && preview.guard > 0) value = String(preview.guard);
  const extras = preview.kinds.slice(1).map((kind) => icon(INTENT_GLYPHS[kind])).join('');
  return `<div class="intent-flag ${primary}" data-tip="intent"><div class="cloth paper inked">`
    + `<span class="mark">${icon(INTENT_GLYPHS[primary])}</span>`
    + `${value ? `<span class="value">${value}</span>` : ''}`
    + `${extras ? `<span class="extra">${extras}</span>` : ''}`
    + '</div></div>';
}

/** The intent flag for an enemy in a combat state, or empty markup when it shows none. */
export function enemyIntentMarkup(state, enemy) {
  if (!enemy.alive || !enemy.intent) return '';
  return intentFlagMarkup(previewIntent(state, enemy));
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

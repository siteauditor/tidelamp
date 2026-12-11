// The rest site: a fire on a quiet island. Mend (heal 30% of max HP, more with a Star Compass) or trim the
// wick (upgrade one card).

import { canUpgrade, getCardDef } from '../data/cardLibrary.js';
import { getKeepsakeDef } from '../data/keepsakes.js';

export const REST_HEAL_SHARE = 0.3;

/** HP the fire would restore now, before the cap at max HP. */
export function restHealAmount(run) {
  const bonus = run.keepsakes.reduce((sum, id) => sum + (getKeepsakeDef(id).run?.restHeal ?? 0), 0);
  return Math.round(run.maxHp * REST_HEAL_SHARE) + bonus;
}

/** Indexes of deck cards that can still be upgraded. */
export function upgradableIndexes(run) {
  return run.deck.map((card, index) => ({ card, index })).filter(({ card }) => !card.up && canUpgrade(card.id)).map(({ index }) => index);
}

/** The definitions a card would have before and after an upgrade, for the side-by-side preview. */
export function upgradePreview(card) {
  return { before: getCardDef(card.id, false), after: getCardDef(card.id, true) };
}

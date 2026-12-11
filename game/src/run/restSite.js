// The rest site: a fire on a quiet island. Mend (heal 30% of max HP) or trim the wick (upgrade one card).

import { canUpgrade, getCardDef } from '../data/cardLibrary.js';

export const REST_HEAL_SHARE = 0.3;

/** HP the fire would restore now. */
export function restHealAmount(run) {
  return Math.round(run.maxHp * REST_HEAL_SHARE);
}

/** Indexes of deck cards that can still be upgraded. */
export function upgradableIndexes(run) {
  return run.deck.map((card, index) => ({ card, index })).filter(({ card }) => !card.up && canUpgrade(card.id)).map(({ index }) => index);
}

/** The definitions a card would have before and after an upgrade, for the side-by-side preview. */
export function upgradePreview(card) {
  return { before: getCardDef(card.id, false), after: getCardDef(card.id, true) };
}

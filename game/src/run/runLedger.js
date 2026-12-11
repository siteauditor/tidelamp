// The keeper's ledger between fights: every change to HP, max HP, pearls, the deck and the keepsakes goes
// through here, clamped to its limits, and leaves an event for the ship's log. The run, the market, the rest
// site and the unknown islands all write through these few functions.

import { canUpgrade, draftableCards, getCardDef } from '../data/cardLibrary.js';
import { getKeepsakeDef } from '../data/keepsakes.js';
import { randomInt, shuffleInPlace } from '../core/seededRandom.js';

/** Heal (n > 0) or hurt (n < 0) the keeper outside combat, never below 1 HP or above the maximum. */
export function changeHp(run, n, events) {
  const before = run.hp;
  run.hp = Math.max(1, Math.min(run.maxHp, run.hp + n));
  const amount = run.hp - before;
  if (amount !== 0) events.push({ type: amount > 0 ? 'heal' : 'hurt', amount: Math.abs(amount) });
}

/** Raise or lower max HP; current HP follows a raise and is clamped by a cut. */
export function changeMaxHp(run, n, events) {
  run.maxHp = Math.max(1, run.maxHp + n);
  run.hp = Math.max(1, Math.min(run.maxHp, run.hp + Math.max(0, n)));
  events.push({ type: 'maxHp', amount: n });
}

/** Add or spend pearls (never below 0). */
export function changePearls(run, n, events) {
  run.pearls = Math.max(0, run.pearls + n);
  events.push({ type: 'pearls', amount: n });
}

/** Add a card to the deck. */
export function addCard(run, id, events, up = false) {
  run.deck.push({ id, up });
  run.stats.cardsAdded += 1;
  events.push({ type: 'cardAdded', id });
}

/** A random draftable card id of a rarity, from a stream. */
export function randomCardOfRarity(run, rarity, stream) {
  const options = draftableCards().filter((card) => card.rarity === rarity);
  return options[randomInt(run.rng, stream, options.length)].id;
}

/** Remove the deck card at `index`. Returns false when there is no such card. */
export function removeCard(run, index, events) {
  const card = run.deck[index];
  if (!card) return false;
  run.deck.splice(index, 1);
  run.stats.cardsRemoved += 1;
  events.push({ type: 'cardRemoved', id: card.id });
  return true;
}

/** Upgrade the deck card at `index`. Returns false when it cannot be upgraded. */
export function upgradeCard(run, index, events) {
  const card = run.deck[index];
  if (!card || card.up || !canUpgrade(card.id)) return false;
  card.up = true;
  events.push({ type: 'upgrade', id: card.id, name: getCardDef(card.id, true).name });
  return true;
}

/** Upgrade up to `n` random upgradable cards, drawn from a stream. */
export function upgradeRandomCards(run, n, stream, events) {
  const indexes = run.deck.map((card, index) => index).filter((index) => !run.deck[index].up && canUpgrade(run.deck[index].id));
  for (const index of shuffleInPlace(run.rng, stream, indexes).slice(0, n)) upgradeCard(run, index, events);
}

/** Take a keepsake: it joins the end of the acquisition order and applies any run bonus at once. */
export function gainKeepsake(run, id, events) {
  if (run.keepsakes.includes(id)) return;
  run.keepsakes.push(id);
  events.push({ type: 'keepsake', id });
  const bonus = getKeepsakeDef(id).run;
  if (bonus?.maxHp) changeMaxHp(run, bonus.maxHp, events);
}

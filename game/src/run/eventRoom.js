// An unknown island: which encounter the keeper meets (never the same one twice in a run while others remain),
// whether a choice is affordable, and what it does. Choices that need the keeper to pick a card leave a pick
// open; a choice that starts a fight hands the run its encounter. Draws use the 'events' stream.

import { randomInt } from '../core/seededRandom.js';
import { EVENT_IDS, getEventDef } from '../data/events.js';
import { addCard, changeHp, changeMaxHp, changePearls, gainKeepsake, randomCardOfRarity, upgradeRandomCards } from './runLedger.js';
import { rollKeepsakes } from './rewards.js';
import { upgradableIndexes } from './restSite.js';

/** Pick the event for an unknown island, preferring ones not yet met this run. */
export function rollEvent(run) {
  const fresh = EVENT_IDS.filter((id) => !run.seenEvents.includes(id));
  const pool = fresh.length > 0 ? fresh : EVENT_IDS;
  const id = pool[randomInt(run.rng, 'events', pool.length)];
  run.seenEvents.push(id);
  return { id, chosen: null, outcome: null };
}

/** Why a choice cannot be taken now, or null. HP costs need the keeper to survive them. */
export function choiceBlocker(run, choice) {
  if (choice.needs?.pearls && run.pearls < choice.needs.pearls) return `Needs ${choice.needs.pearls} pearls`;
  if (choice.needs?.hp && run.hp <= choice.needs.hp) return 'Too hurt to pay';
  const pick = choice.effects.find((effect) => effect.op === 'pick')?.kind;
  if (pick === 'upgrade' && upgradableIndexes(run).length === 0) return 'Nothing left to upgrade';
  if (pick === 'remove' && run.deck.length <= 5) return 'Your deck is too thin';
  return null;
}

/**
 * Apply a choice's effects in order. Returns what the run must do next: `pick` (remove or upgrade a card of
 * the keeper's choice) or `fight` (the event's encounter), else nothing.
 */
export function applyEventChoice(run, index, events) {
  const def = getEventDef(run.event.id);
  const choice = def.choices[index];
  const next = { pick: null, fight: null };
  for (const effect of choice.effects) {
    if (effect.op === 'hp') changeHp(run, effect.n, events);
    else if (effect.op === 'maxHp') changeMaxHp(run, effect.n, events);
    else if (effect.op === 'pearls') changePearls(run, effect.n, events);
    else if (effect.op === 'addCard') {
      const id = effect.id ?? randomCardOfRarity(run, effect.rarity, 'events');
      for (let copy = 0; copy < (effect.count ?? 1); copy += 1) addCard(run, id, events);
    } else if (effect.op === 'upgradeRandom') upgradeRandomCards(run, effect.n, 'events', events);
    else if (effect.op === 'keepsake') {
      const [id] = rollKeepsakes(run.rng, run.keepsakes, 1, 'events');
      if (id) gainKeepsake(run, id, events);
    } else if (effect.op === 'pick') next.pick = effect.kind;
    else if (effect.op === 'fight') next.fight = effect;
    else throw new Error(`eventRoom: unknown effect ${effect.op}`);
  }
  run.event.chosen = index;
  run.event.outcome = choice.outcome;
  events.push({ type: 'eventChoice', id: def.id, index });
  return next;
}

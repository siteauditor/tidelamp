// Spoils after a room: three different cards to choose one from (rarity odds by room, with a pity counter that
// raises the rare odds every time a rare fails to show), pearls by room tier, and keepsakes: one from elites
// and treasure, a choice of three from bosses, who also offer only rare cards. Draws use the 'rewards' stream.

import { weightedPick, randomInt } from '../core/seededRandom.js';
import { draftableCards } from '../data/cardLibrary.js';
import { KEEPSAKE_WEIGHTS, offerableKeepsakes } from '../data/keepsakes.js';

/** Base rarity weights by room; `rare` grows by the run's pity counter. */
export const RARITY_ODDS = Object.freeze({
  fight: { common: 62, uncommon: 35, rare: 3 },
  elite: { common: 45, uncommon: 43, rare: 12 },
  shop: { common: 50, uncommon: 38, rare: 12 },
  boss: { common: 0, uncommon: 0, rare: 100 },
});
const PEARLS = { fight: [12, 18], event: [12, 18], elite: [28, 36], boss: [70, 80], treasure: [20, 30] };
/** Pity added to the rare weight for each non-rare card offered; reset when a rare is offered. */
export const PITY_STEP = 1;

/**
 * `count` different draftable card ids for a room. `pity` is the run's counter object ({ rare }); it rises
 * for each common or uncommon offered and resets when a rare appears. `exclude` lists ids already shown.
 */
export function rollCardChoices(rng, room, pity, count = 3, exclude = []) {
  const odds = RARITY_ODDS[room] ?? RARITY_ODDS.fight;
  const pool = draftableCards();
  const chosen = [];
  for (let attempt = 0; chosen.length < count && attempt < 60; attempt += 1) {
    const weights = Object.entries(odds).map(([id, weight]) => ({ id, weight: id === 'rare' && weight > 0 ? weight + pity.rare : weight }));
    const rarity = weightedPick(rng, 'rewards', weights).id;
    const options = pool.filter((card) => card.rarity === rarity && !chosen.includes(card.id) && !exclude.includes(card.id));
    if (options.length === 0) continue;
    chosen.push(options[randomInt(rng, 'rewards', options.length)].id);
    pity.rare = rarity === 'rare' ? 0 : pity.rare + PITY_STEP;
  }
  return chosen;
}

/** Pearls for a room. */
export function rollPearls(rng, room) {
  const [low, high] = PEARLS[room] ?? PEARLS.fight;
  return low + randomInt(rng, 'rewards', high - low + 1);
}

/** Up to `count` different keepsakes the keeper does not carry yet, weighted by rarity (commons most often). */
export function rollKeepsakes(rng, owned, count = 1, stream = 'rewards') {
  const options = offerableKeepsakes().filter((keepsake) => !owned.includes(keepsake.id));
  const picked = [];
  while (picked.length < count && options.length > 0) {
    const entry = weightedPick(rng, stream, options.map((keepsake) => ({ id: keepsake.id, weight: KEEPSAKE_WEIGHTS[keepsake.rarity] })));
    picked.push(entry.id);
    options.splice(options.findIndex((keepsake) => keepsake.id === entry.id), 1);
  }
  return picked;
}

/** The full spoils of a cleared room: card choices, pearls and keepsake choices, nothing taken yet. */
export function rollSpoils(rng, room, ownedKeepsakes, pity) {
  const cardRoom = room === 'event' ? 'fight' : room;
  const keepsakeCount = room === 'boss' ? 3 : room === 'elite' || room === 'treasure' ? 1 : 0;
  return {
    room,
    cards: room === 'treasure' ? [] : rollCardChoices(rng, cardRoom, pity),
    pearls: rollPearls(rng, room),
    keepsakes: rollKeepsakes(rng, ownedKeepsakes, keepsakeCount),
    taken: { card: false, pearls: false, keepsake: false },
  };
}

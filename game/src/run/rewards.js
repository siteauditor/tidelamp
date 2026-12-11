// Spoils after a room: three cards to choose one from (rarity odds by room, no duplicates in one offer),
// brass by room tier, and a keepsake from elites, bosses and treasure. Draws use the 'rewards' stream.

import { weightedPick, randomInt, shuffleInPlace } from '../core/seededRandom.js';
import { draftableCards } from '../data/cardLibrary.js';
import { offerableKeepsakes } from '../data/keepsakes.js';

const RARITY_ODDS = {
  fight: { common: 60, uncommon: 33, rare: 7 },
  elite: { common: 45, uncommon: 40, rare: 15 },
  boss: { common: 0, uncommon: 0, rare: 100 },
};
const BRASS = { fight: [11, 17], elite: [26, 34], boss: [60, 70], treasure: [0, 0] };

/** Three different draftable card ids for a room's reward. */
export function rollCardChoices(rng, room, count = 3) {
  const odds = RARITY_ODDS[room] ?? RARITY_ODDS.fight;
  const pool = draftableCards();
  const chosen = [];
  for (let attempt = 0; chosen.length < count && attempt < 40; attempt += 1) {
    const rarity = weightedPick(rng, 'rewards', Object.entries(odds).map(([id, weight]) => ({ id, weight }))).id;
    const options = pool.filter((card) => card.rarity === rarity && !chosen.includes(card.id));
    if (options.length === 0) continue;
    chosen.push(options[randomInt(rng, 'rewards', options.length)].id);
  }
  return chosen;
}

/** Brass for a room. */
export function rollBrass(rng, room) {
  const [low, high] = BRASS[room] ?? BRASS.fight;
  return low + randomInt(rng, 'rewards', high - low + 1);
}

/** A keepsake the keeper does not carry yet, or null when none are left. */
export function rollKeepsake(rng, owned) {
  const options = offerableKeepsakes().filter((keepsake) => !owned.includes(keepsake.id));
  if (options.length === 0) return null;
  return shuffleInPlace(rng, 'rewards', options.map((keepsake) => keepsake.id))[0];
}

/** The full spoils of a cleared room. */
export function rollSpoils(rng, room, ownedKeepsakes) {
  return {
    room,
    cards: room === 'treasure' ? [] : rollCardChoices(rng, room),
    brass: rollBrass(rng, room),
    keepsake: room === 'elite' || room === 'boss' || room === 'treasure' ? rollKeepsake(rng, ownedKeepsakes) : null,
    taken: { card: false, brass: false, keepsake: false },
  };
}

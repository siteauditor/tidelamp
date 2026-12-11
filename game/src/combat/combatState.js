// The shape of one combat as plain JSON (RNG streams included, so it saves and replays), how it is built
// from the run, and read-only queries over it: card definitions by instance, effective costs, living enemies.

import { getCardDef } from '../data/cardLibrary.js';
import { getEnemyDef } from '../data/enemyRoster.js';
import { emptyStatuses } from '../data/statusRules.js';
import { randomInt, shuffleInPlace } from '../core/seededRandom.js';

export const HAND_LIMIT = 10;
export const DRAW_PER_TURN = 5;
export const BOARD_LIMIT = 4;
export const ZONES = Object.freeze(['draw', 'hand', 'discard', 'exhaust', 'resolving', 'powers']);

/** A new enemy instance, its HP rolled from the combat stream. */
export function createEnemy(state, id) {
  const def = getEnemyDef(id);
  const [low, high] = def.hp;
  const maxHp = low + randomInt(state.rng, 'combat', high - low + 1);
  state.nextEnemyUid += 1;
  return {
    uid: `e${state.nextEnemyUid}`,
    id,
    name: def.name,
    hp: maxHp,
    maxHp,
    guard: 0,
    statuses: emptyStatuses(),
    traits: [...def.traits],
    intent: null,
    history: [],
    lastUsed: {},
    turnIndex: 0,
    patternIndex: 0,
    phase: 1,
    alive: true,
  };
}

/**
 * A combat ready to start: the run's deck as card instances shuffled into the draw pile, the player's HP,
 * the keepsakes in acquisition order and the encounter's enemies left to right.
 * `rng` is copied, so the run's streams advance only when the run takes the combat's back.
 */
export function createCombat({ deck, keepsakes = [], hp, maxHp, maxEnergy = 3, encounter, rng, act = 1, floor = 1, usedOnce = [] }) {
  const state = {
    kind: 'combat',
    version: 1,
    act,
    floor,
    turn: 0,
    phase: 'setup',
    tide: 'high',
    tideLock: 0,
    tideTurns: 0,
    tideTurnsThisTurn: 0,
    bothTides: false,
    energy: 0,
    maxEnergy,
    energyBonus: 0,
    drawBonus: 0,
    player: { hp, maxHp, guard: 0, statuses: emptyStatuses(), traits: [] },
    cards: {},
    nextUid: 0,
    zones: { draw: [], hand: [], discard: [], exhaust: [], resolving: [], powers: [] },
    powers: [],
    passives: {},
    moored: null,
    moorUsed: false,
    keepsakes: [...keepsakes],
    keepsakeCounters: {},
    usedOnce: [...usedOnce],
    enemies: [],
    nextEnemyUid: 0,
    rng: { ...rng },
    flags: { burnedThisTurn: 0, cardsPlayedThisTurn: 0, keepsakeFiredThisTurn: {} },
    stats: { damageDealt: 0, damageTaken: 0, cardsPlayed: 0, turns: 0, burnt: 0 },
  };
  for (const card of deck) {
    const uid = addCardInstance(state, card.id, card.up, false);
    state.zones.draw.push(uid);
  }
  shuffleInPlace(state.rng, 'shuffle', state.zones.draw);
  for (const id of encounter) state.enemies.push(createEnemy(state, id));
  return state;
}

/** Register a card instance and return its uid (`temp` marks cards created during combat). */
export function addCardInstance(state, id, up = false, temp = true) {
  state.nextUid += 1;
  const uid = `c${state.nextUid}`;
  state.cards[uid] = { uid, id, up: Boolean(up), temp };
  return uid;
}

/** Put a played power into play: it joins the power list in play order and switches on any standing rule. */
export function registerPower(state, uid) {
  const card = state.cards[uid];
  const def = getCardDef(card.id, card.up);
  state.powers.push({ uid, id: card.id, up: card.up });
  if (def.power?.always === 'bothTides') state.bothTides = true;
  for (const [key, value] of Object.entries(def.power?.passive ?? {})) state.passives[key] = (state.passives[key] ?? 0) + value;
}

/** The (possibly upgraded) definition of a card instance. */
export function cardDefOf(state, uid) {
  const card = state.cards[uid];
  return getCardDef(card.id, card.up);
}

/** Which zone holds a card instance, or null. */
export function zoneOf(state, uid) {
  for (const zone of ZONES) if (state.zones[zone].includes(uid)) return zone;
  return null;
}

/** Remove a card instance from whatever zone holds it. */
export function removeFromZones(state, uid) {
  for (const zone of ZONES) {
    const index = state.zones[zone].indexOf(uid);
    if (index >= 0) state.zones[zone].splice(index, 1);
  }
}

/** The energy a card costs to play now: 'X' for X cards, null for unplayable ones, never below 0. */
export function effectiveCost(state, uid) {
  const def = cardDefOf(state, uid);
  if (def.unplayable || def.cost === 'none') return null;
  if (def.cost === 'X') return 'X';
  let cost = def.cost;
  if (def.costLess?.per === 'ash') cost -= Math.floor(state.zones.exhaust.length / def.costLess.each);
  return Math.max(0, cost);
}

/** Living enemies, left to right. */
export function livingEnemies(state) {
  return state.enemies.filter((enemy) => enemy.alive);
}

/** An enemy by uid (dead or alive), or undefined. */
export function enemyByUid(state, uid) {
  return state.enemies.find((enemy) => enemy.uid === uid);
}

/** The fighter a source or target names: 'player' or an enemy uid. */
export function fighterOf(state, ref) {
  return ref === 'player' ? state.player : enemyByUid(state, ref);
}

/** Total card instances across every zone (for conservation checks). */
export function cardCount(state) {
  return ZONES.reduce((sum, zone) => sum + state.zones[zone].length, 0);
}

/** The run deck this combat started from, minus cards created during it. */
export function permanentCards(state) {
  return Object.values(state.cards).filter((card) => !card.temp);
}

/** Whether the enemy is a boss (bosses change at half HP and get intro plates). */
export function isBoss(enemy) {
  return getEnemyDef(enemy.id).tier === 'boss';
}

/**
 * What the table shows at one instant: fighters' HP, Guard, statuses and intents, the hand, pile counts,
 * energy and tide. The interface replays these one event at a time.
 */
export function displayFrame(state) {
  const fighter = (unit) => ({ hp: unit.hp, maxHp: unit.maxHp, guard: unit.guard, statuses: { ...unit.statuses } });
  return {
    player: fighter(state.player),
    enemies: state.enemies.map((enemy) => ({
      ...fighter(enemy), uid: enemy.uid, id: enemy.id, name: enemy.name, alive: enemy.alive, intent: enemy.intent ? { ...enemy.intent } : null,
      traits: [...enemy.traits], phase: enemy.phase,
    })),
    hand: [...state.zones.hand],
    counts: { draw: state.zones.draw.length, discard: state.zones.discard.length, exhaust: state.zones.exhaust.length },
    energy: state.energy,
    tide: state.tide,
    tideLock: state.tideLock,
    moored: state.moored,
    powers: state.powers.map((power) => ({ id: power.id, up: power.up })),
    turn: state.turn,
    phase: state.phase,
  };
}

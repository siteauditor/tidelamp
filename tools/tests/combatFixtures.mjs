// Test fixtures: build a combat in an exact situation (hand, piles, enemies, tide, energy, statuses) without
// going through random draws, then drive it with the same dispatcher the game uses.

import { addCardInstance, createCombat, registerPower } from '../../game/src/combat/combatState.js';
import { chooseIntent } from '../../game/src/combat/enemyIntents.js';
import { dispatchCombat } from '../../game/src/combat/turnFlow.js';
import { createStreams } from '../../game/src/core/seededRandom.js';
import { createContext, drainQueue, enqueue } from '../../game/src/core/effectQueue.js';
import { applyEffect, fireTrigger } from '../../game/src/combat/cardEffects.js';
import { checkDeaths } from '../../game/src/combat/turnFlow.js';

function spec(entry) {
  return Array.isArray(entry) ? { id: entry[0], up: Boolean(entry[1]) } : { id: entry, up: false };
}

/**
 * A combat on turn 1 of the player's phase with exactly these cards and enemies.
 * enemyHp sets each enemy's HP and max HP; intents picks each enemy's shown move by id.
 */
export function setupCombat(options = {}) {
  const {
    hand = [], draw = [], discard = [], exhaust = [], powers = [], enemies = ['wreckCrab'], keepsakes = [],
    tide = 'high', energy = 3, hp = 72, maxHp = 72, seed = 'fixture', enemyHp = [], intents = [], player = {},
  } = options;
  const state = createCombat({ deck: [], keepsakes, hp, maxHp, encounter: enemies, rng: createStreams(seed) });
  state.phase = 'player';
  state.turn = 1;
  state.tide = tide;
  state.energy = energy;
  Object.assign(state.player.statuses, player.statuses ?? {});
  state.player.guard = player.guard ?? 0;
  const place = (zone, list) => list.map((entry) => {
    const { id, up } = spec(entry);
    const uid = addCardInstance(state, id, up, false);
    state.zones[zone].push(uid);
    return uid;
  });
  const uids = {
    hand: place('hand', hand),
    draw: place('draw', draw),
    discard: place('discard', discard),
    exhaust: place('exhaust', exhaust),
  };
  for (const entry of powers) {
    const { id, up } = spec(entry);
    const uid = addCardInstance(state, id, up, false);
    state.zones.powers.push(uid);
    registerPower(state, uid);
  }
  state.enemies.forEach((enemy, index) => {
    if (enemyHp[index] !== undefined) {
      enemy.hp = enemyHp[index];
      enemy.maxHp = Math.max(enemy.maxHp, enemyHp[index]);
    }
    chooseIntent(state, enemy);
    if (intents[index]) setIntent(enemy, intents[index]);
  });
  return { state, uids };
}

/** Force the move an enemy shows. */
export function setIntent(enemy, move) {
  enemy.intent = { move };
}

/** Dispatch one action; returns { state, events }. */
export function act(state, action) {
  return dispatchCombat(state, action);
}

/** Play the hand card with this id (first match) at an optional enemy index. */
export function playId(state, id, enemyIndex = null) {
  const uid = state.zones.hand.find((candidate) => state.cards[candidate].id === id);
  if (!uid) throw new Error(`fixture: ${id} not in hand`);
  const target = enemyIndex === null ? undefined : state.enemies[enemyIndex].uid;
  return dispatchCombat(state, { type: 'play', uid, target });
}

/** Resolve raw effects against a state (mutating it) through the real queue and death checks. */
export function resolveEffects(state, effects) {
  const ctx = createContext(state);
  for (const effect of effects) enqueue(ctx, effect);
  drainQueue(ctx, applyEffect, checkDeaths);
  return ctx.events;
}

/**
 * Fire one trigger hook (onTurnStart, onTideTurn, onBurn, ...) through the real trigger order and queue, as the
 * engine does at that moment (`phaseStep` decides whether draw and energy wait for the next turn).
 */
export function fireHook(state, hook, phaseStep = 'action') {
  const ctx = createContext(state);
  ctx.phaseStep = phaseStep;
  fireTrigger(ctx, hook, hook === 'onTurnStart');
  drainQueue(ctx, applyEffect, checkDeaths);
  return ctx.events;
}

/**
 * Every number a golden test compares, read from a combat. `subject` is the uid of the enemy the case is
 * about (the target of a card, the actor of a move); `dmg` is the HP it has lost (negative when healed) and
 * `o*` sums the other living enemies.
 */
export function measure(state, subject) {
  const enemy = state.enemies.find((candidate) => candidate.uid === subject);
  const others = state.enemies.filter((candidate) => candidate.uid !== subject && candidate.alive);
  const sum = (read) => others.reduce((total, other) => total + read(other), 0);
  const { statuses } = state.player;
  return {
    dmg: -enemy.hp, eGuard: enemy.guard, eBrine: enemy.statuses.brine, eSoaked: enemy.statuses.soaked, eRusted: enemy.statuses.rusted,
    eKindle: enemy.statuses.kindle, eBarnacled: enemy.statuses.barnacled,
    oHp: sum((other) => other.hp), oGuard: sum((other) => other.guard), oKindle: sum((other) => other.statuses.kindle),
    enemies: state.enemies.filter((candidate) => candidate.alive).length,
    hp: state.player.hp, guard: state.player.guard, energy: state.energy, kindle: statuses.kindle,
    pSoaked: statuses.soaked, pRusted: statuses.rusted, pBrine: statuses.brine, pFog: statuses.fogbound, pBarnacled: statuses.barnacled,
    hand: state.zones.hand.length, draw: state.zones.draw.length, discard: state.zones.discard.length, ash: state.zones.exhaust.length,
    powers: state.zones.powers.length, turns: state.tideTurns, lock: state.tideLock, bonusEnergy: state.energyBonus, bonusDraw: state.drawBonus,
  };
}

/** The change between two measures, keeping only the numbers that moved. */
export function changes(before, after) {
  const moved = {};
  for (const key of Object.keys(before)) {
    if (after[key] !== before[key]) moved[key] = after[key] - before[key];
  }
  return moved;
}

/** The event types in order, for sequence assertions. */
export function types(events) {
  return events.map((event) => event.type);
}

/** The ids of the cards in a zone. */
export function idsIn(state, zone) {
  return state.zones[zone].map((uid) => state.cards[uid].id);
}

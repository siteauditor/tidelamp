// Test fixtures: build a combat in an exact situation (hand, piles, enemies, tide, energy, statuses) without
// going through random draws, then drive it with the same dispatcher the game uses.

import { addCardInstance, createCombat } from '../../game/src/combat/combatState.js';
import { chooseIntent } from '../../game/src/combat/enemyIntents.js';
import { dispatchCombat } from '../../game/src/combat/turnFlow.js';
import { createStreams } from '../../game/src/core/seededRandom.js';
import { createContext, drainQueue, enqueue } from '../../game/src/core/effectQueue.js';
import { applyEffect } from '../../game/src/combat/cardEffects.js';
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
    state.powers.push({ uid, id, up });
    if (id === 'kingTide') state.bothTides = true;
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

/** The event types in order, for sequence assertions. */
export function types(events) {
  return events.map((event) => event.type);
}

/** The ids of the cards in a zone. */
export function idsIn(state, zone) {
  return state.zones[zone].map((uid) => state.cards[uid].id);
}

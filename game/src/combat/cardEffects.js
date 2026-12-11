// How each effect resolves. One handler per op (attack, guard, status, multiplyStatus, brineBurst, heal,
// loseHp, draw, energy, turnTide, lockTide, burnMoored, burnPile, burnHand, burnSelf, recover, create,
// summon); conditions; targeting; drawing with reshuffles and the hand limit; burning; and trigger collection
// in the order the rules fix: powers in play order, then keepsakes in acquisition order, then enemies left
// to right. Also the live numbers a card face shows.

import { emit, enqueueAll } from '../core/effectQueue.js';
import { pickOne, shuffleInPlace } from '../core/seededRandom.js';
import { getCardDef } from '../data/cardLibrary.js';
import { getEnemyDef } from '../data/enemyRoster.js';
import { getKeepsakeDef } from '../data/keepsakes.js';
import { absorbWithGuard, attackHit, loseHp } from './damageMath.js';
import { flipTide, tideBonusApplies } from './tideCycle.js';
import { chooseIntent } from './enemyIntents.js';
import {
  BOARD_LIMIT, HAND_LIMIT, addCardInstance, createEnemy, enemyByUid, fighterOf, livingEnemies, removeFromZones,
} from './combatState.js';

/** Conditions an effect can name in `when`, checked as it resolves. */
export const CONDITIONS = Object.freeze({
  tideTurnedThisTurn: (state) => state.tideTurnsThisTurn > 0,
  noGuard: (state) => state.player.guard === 0,
});

/** Resolve one queued effect. Effects whose Flow, Ebb or `when` condition does not hold are skipped. */
export function applyEffect(ctx, effect) {
  const { state } = ctx;
  if (effect.tide && !tideBonusApplies(state, effect.tide, effect.source === 'player')) return;
  if (effect.when && !CONDITIONS[effect.when](state)) return;
  const source = fighterOf(state, effect.source);
  if (!source || !isAlive(source)) return;
  const handler = HANDLERS[effect.op];
  if (!handler) throw new Error(`cardEffects: unknown op ${effect.op}`);
  handler(ctx, effect, source);
}

/** Living means HP above 0 (and, for an enemy, not yet removed). */
export function isAlive(fighter) {
  return fighter.hp > 0 && fighter.alive !== false;
}

/** 'player' or the enemy's uid. */
export function refOf(state, fighter) {
  return fighter === state.player ? 'player' : fighter.uid;
}

/** What each `per` counts: Brine on the target, cards in Ash or hand, tide turns, Kindle, energy spent on X. */
const PER_COUNTS = {
  targetBrine: (state, effect, target) => target?.statuses?.brine ?? 0,
  ash: (state) => state.zones.exhaust.length,
  hand: (state) => state.zones.hand.length,
  discard: (state) => state.zones.discard.length,
  tideTurns: (state) => state.tideTurns,
  tideTurnsThisTurn: (state) => state.tideTurnsThisTurn,
  kindle: (state) => state.player.statuses.kindle,
  X: (state, effect) => effect.x ?? 0,
};

/** An effect's amount against a target: its printed `n` plus `each` for every thing its `per` counts. */
export function effectAmount(state, effect, target) {
  const amount = effect.n ?? 0;
  if (!effect.per) return amount;
  return amount + effect.each * PER_COUNTS[effect.per](state, effect, target);
}

/** How many hits an attack makes: X cards use the energy spent on them. */
export function hitCount(effect) {
  if (effect.hits === 'X') return effect.x ?? 0;
  return effect.hits ?? 1;
}

/** Ops that land on the card's chosen enemy when they name no `to`; every other op defaults to its source. */
const TARGETED_OPS = new Set(['attack', 'status', 'multiplyStatus', 'brineBurst']);

/** The fighters an effect lands on, by its `to` (default: the chosen target for attacks and statuses, else the source). */
export function resolveTargets(state, effect, source) {
  const to = effect.to ?? (TARGETED_OPS.has(effect.op) && effect.chosen ? 'target' : 'self');
  if (to === 'target') {
    const target = enemyByUid(state, effect.chosen);
    return target && isAlive(target) ? [target] : [];
  }
  if (to === 'all' || to === 'allies') return livingEnemies(state).filter(isAlive);
  if (to === 'player') return [state.player];
  if (to === 'self') return [source];
  if (to === 'random') {
    const living = livingEnemies(state).filter(isAlive);
    return living.length > 0 ? [pickOne(state.rng, 'combat', living)] : [];
  }
  throw new Error(`cardEffects: unknown target ${to}`);
}

function strike(ctx, attacker, target, effect) {
  const { state } = ctx;
  const amount = attackHit(effectAmount(state, effect, target), attacker, target, state.tide);
  const { blocked, lost } = effect.pierce ? { blocked: 0, lost: loseHp(target, amount) } : absorbWithGuard(target, amount);
  emit(ctx, { type: 'hit', source: refOf(state, attacker), target: refOf(state, target), amount, blocked, lost, pierce: Boolean(effect.pierce) });
  if (attacker === state.player) state.stats.damageDealt += lost;
  if (target === state.player) state.stats.damageTaken += lost;
  const thorns = target.statuses.barnacled;
  if (thorns > 0 && isAlive(attacker)) {
    const back = absorbWithGuard(attacker, thorns);
    emit(ctx, { type: 'hit', source: refOf(state, target), target: refOf(state, attacker), amount: thorns, blocked: back.blocked, lost: back.lost, retaliation: true });
    if (attacker === state.player) state.stats.damageTaken += back.lost;
  }
}

const HANDLERS = {
  attack(ctx, effect, attacker) {
    const { state } = ctx;
    const hits = hitCount(effect);
    if (effect.to === 'random') {
      for (let index = 0; index < hits && isAlive(attacker); index += 1) {
        const living = livingEnemies(state).filter(isAlive);
        if (living.length === 0) break;
        strike(ctx, attacker, pickOne(state.rng, 'combat', living), effect);
      }
      return;
    }
    const targets = resolveTargets(state, effect, attacker);
    if (targets.length === 0) emit(ctx, { type: 'fizzle', op: 'attack', reason: 'target gone' });
    for (const target of targets) {
      for (let index = 0; index < hits; index += 1) {
        if (!isAlive(target) || !isAlive(attacker)) break;
        strike(ctx, attacker, target, effect);
      }
    }
  },
  guard(ctx, effect, source) {
    for (const target of resolveTargets(ctx.state, effect, source)) {
      const amount = effectAmount(ctx.state, effect, target);
      target.guard += amount;
      emit(ctx, { type: 'guard', target: refOf(ctx.state, target), amount });
    }
  },
  status(ctx, effect, source) {
    const targets = resolveTargets(ctx.state, effect, source);
    if (targets.length === 0) emit(ctx, { type: 'fizzle', op: 'status', reason: 'target gone' });
    const bonus = effect.status === 'brine' && effect.source === 'player' ? ctx.state.passives.brineBonus ?? 0 : 0;
    for (const target of targets) {
      const amount = effectAmount(ctx.state, effect, target) + (target === ctx.state.player ? 0 : bonus);
      target.statuses[effect.status] += amount;
      emit(ctx, { type: 'status', target: refOf(ctx.state, target), status: effect.status, amount });
    }
  },
  brineBurst(ctx, effect, source) {
    const targets = resolveTargets(ctx.state, effect, source);
    if (targets.length === 0) emit(ctx, { type: 'fizzle', op: 'brineBurst', reason: 'target gone' });
    for (const target of targets) {
      for (let index = 0; index < (effect.times ?? 1) && isAlive(target); index += 1) {
        const lost = loseHp(target, target.statuses.brine);
        ctx.state.stats.damageDealt += lost;
        emit(ctx, { type: 'hpLoss', target: refOf(ctx.state, target), amount: lost, cause: 'brine' });
      }
    }
  },
  multiplyStatus(ctx, effect, source) {
    for (const target of resolveTargets(ctx.state, effect, source)) {
      const added = target.statuses[effect.status] * (effect.factor - 1);
      target.statuses[effect.status] += added;
      emit(ctx, { type: 'status', target: refOf(ctx.state, target), status: effect.status, amount: added });
    }
  },
  heal(ctx, effect, source) {
    for (const target of resolveTargets(ctx.state, effect, source)) {
      const healed = Math.min(target.maxHp - target.hp, effect.n);
      target.hp += healed;
      emit(ctx, { type: 'heal', target: refOf(ctx.state, target), amount: healed });
    }
  },
  loseHp(ctx, effect, source) {
    for (const target of resolveTargets(ctx.state, effect, source)) {
      const lost = loseHp(target, effect.n);
      if (target === ctx.state.player) ctx.state.stats.damageTaken += lost;
      emit(ctx, { type: 'hpLoss', target: refOf(ctx.state, target), amount: lost, cause: effect.cause ?? 'effect' });
    }
  },
  draw(ctx, effect) {
    if (banksForNextTurn(ctx)) ctx.state.drawBonus += effect.n;
    else drawCards(ctx, effect.n);
  },
  energy(ctx, effect) {
    if (banksForNextTurn(ctx)) ctx.state.energyBonus += effect.n;
    else ctx.state.energy += effect.n;
    emit(ctx, { type: 'energy', amount: effect.n, banked: banksForNextTurn(ctx) });
  },
  turnTide(ctx) {
    const tide = flipTide(ctx.state);
    emit(ctx, { type: 'tide', tide, cause: 'card' });
    fireTrigger(ctx, 'onTideTurn');
  },
  lockTide(ctx, effect) {
    ctx.state.tideLock += effect.n;
    emit(ctx, { type: 'tideLock', rounds: ctx.state.tideLock });
  },
  burnMoored(ctx, effect) {
    const { state } = ctx;
    const uid = state.moored;
    if (!uid || !state.zones.hand.includes(uid)) {
      emit(ctx, { type: 'fizzle', op: 'burnMoored', reason: 'nothing moored' });
      return;
    }
    burnCard(ctx, uid);
    ctx.queue.unshift(...(effect.then ?? []).map((then) => ({ ...then, source: effect.source, chosen: effect.chosen })));
  },
  burnPile(ctx, effect) {
    const pile = ctx.state.zones[effect.from];
    const burnt = pile.slice(-(effect.n ?? 1)).reverse();
    if (burnt.length === 0) {
      emit(ctx, { type: 'fizzle', op: 'burnPile', reason: `${effect.from} empty` });
      return;
    }
    for (const uid of burnt) burnCard(ctx, uid);
    ctx.queue.unshift(...(effect.then ?? []).map((then) => ({ ...then, source: effect.source, chosen: effect.chosen })));
  },
  burnHand(ctx, effect) {
    const { state } = ctx;
    const burnt = state.zones.hand.filter((uid) => uid !== state.moored);
    for (const uid of burnt) burnCard(ctx, uid);
    const follow = [];
    for (let index = 0; index < burnt.length; index += 1) follow.push(...(effect.perCard ?? []));
    ctx.queue.unshift(...follow.map((then) => ({ ...then, source: effect.source })));
  },
  burnSelf(ctx, effect) {
    if (effect.cardUid && ctx.state.zones.hand.includes(effect.cardUid)) burnCard(ctx, effect.cardUid);
  },
  recover(ctx, effect) {
    const { state } = ctx;
    for (let index = 0; index < (effect.n ?? 1); index += 1) {
      const uid = state.zones.discard.at(-1);
      if (!uid || state.zones.hand.length >= HAND_LIMIT) {
        emit(ctx, { type: 'fizzle', op: 'recover', reason: uid ? 'hand full' : 'discard empty' });
        return;
      }
      state.zones.discard.pop();
      state.zones.hand.push(uid);
      emit(ctx, { type: 'recover', uid });
    }
  },
  create(ctx, effect) {
    const { state } = ctx;
    for (let index = 0; index < (effect.count ?? 1); index += 1) {
      const uid = addCardInstance(state, effect.card, effect.up ?? false, true);
      const zone = effect.to === 'hand' && state.zones.hand.length >= HAND_LIMIT ? 'discard' : effect.to;
      state.zones[zone].push(uid);
      emit(ctx, { type: 'create', uid, zone, overflow: zone !== effect.to });
    }
  },
  summon(ctx, effect, source) {
    const { state } = ctx;
    for (let index = 0; index < (effect.count ?? 1); index += 1) {
      if (livingEnemies(state).length >= BOARD_LIMIT) {
        emit(ctx, { type: 'fizzle', op: 'summon', reason: 'board full', source: source.uid });
        continue;
      }
      const enemy = createEnemy(state, effect.enemy);
      state.enemies.splice(state.enemies.indexOf(source), 0, enemy);
      chooseIntent(state, enemy);
      emit(ctx, { type: 'summon', uid: enemy.uid, id: enemy.id });
    }
  },
};

/** Draw and energy gained at turn start or during the enemy phase wait for the player's next turn. */
function banksForNextTurn(ctx) {
  return ctx.phaseStep === 'turnStart' || ctx.state.phase === 'enemy';
}

/** Draw `count` cards: reshuffle the discard when the draw pile empties; past the hand limit cards go to discard. */
export function drawCards(ctx, count) {
  const { state } = ctx;
  for (let index = 0; index < count; index += 1) {
    if (state.zones.draw.length === 0) {
      if (state.zones.discard.length === 0) {
        emit(ctx, { type: 'drawStop' });
        return;
      }
      state.zones.draw = shuffleInPlace(state.rng, 'shuffle', state.zones.discard.splice(0));
      emit(ctx, { type: 'shuffle', count: state.zones.draw.length });
    }
    const uid = state.zones.draw.pop();
    if (state.zones.hand.length >= HAND_LIMIT) {
      state.zones.discard.push(uid);
      emit(ctx, { type: 'overdraw', uid });
    } else {
      state.zones.hand.push(uid);
      emit(ctx, { type: 'draw', uid });
    }
  }
}

/** Put a card in the Ash pile; a moored card loses its moor. Fires burn triggers. */
export function burnCard(ctx, uid) {
  const { state } = ctx;
  removeFromZones(state, uid);
  state.zones.exhaust.push(uid);
  if (state.moored === uid) state.moored = null;
  state.flags.burnedThisTurn += 1;
  state.stats.burnt += 1;
  emit(ctx, { type: 'burn', uid });
  fireTrigger(ctx, 'onBurn');
}

/**
 * Queue every effect hooked to `hook`: powers in play order, keepsakes in acquisition order, enemies left to
 * right. Turn-start triggers put keepsakes before powers (`keepsakesFirst`), as the turn order fixes.
 */
export function fireTrigger(ctx, hook, keepsakesFirst = false) {
  if (keepsakesFirst) {
    queueKeepsakeHooks(ctx, hook);
    queuePowerHooks(ctx, hook);
  } else {
    queuePowerHooks(ctx, hook);
    queueKeepsakeHooks(ctx, hook);
  }
  for (const enemy of livingEnemies(ctx.state)) {
    const def = getEnemyDef(enemy.id);
    const effects = (enemy.phase === 2 ? def.phase2?.hooks : def.hooks)?.[hook];
    if (effects) enqueueAll(ctx, effects, { source: enemy.uid });
  }
}

function queuePowerHooks(ctx, hook) {
  for (const power of ctx.state.powers) {
    const effects = getCardDef(power.id, power.up).power?.[hook];
    if (effects) enqueueAll(ctx, effects, { source: 'player', origin: power.uid });
  }
}

function queueKeepsakeHooks(ctx, hook) {
  const { state } = ctx;
  for (const id of state.keepsakes) {
    const def = getKeepsakeDef(id);
    const effects = def.hooks?.[hook];
    if (!effects) continue;
    if (def.oncePerTurn) {
      const key = `${id}:${hook}`;
      if (state.flags.keepsakeFiredThisTurn[key]) continue;
      state.flags.keepsakeFiredThisTurn[key] = true;
    }
    if (def.every) {
      state.keepsakeCounters[id] = (state.keepsakeCounters[id] ?? 0) + 1;
      if (state.keepsakeCounters[id] % def.every !== 0) continue;
    }
    emit(ctx, { type: 'keepsake', id, hook });
    enqueueAll(ctx, effects, { source: 'player', origin: id });
  }
}

/**
 * The numbers a card face prints now, keyed like its text tokens: n0.. per effect (attack amounts through
 * the damage function, against `targetUid` when given), h0.. hit counts, p0.. power amounts, t0.. the amounts
 * of a burn's follow-up, e0.. in-hand effects. `base` holds the printed values with no modifiers, for colouring.
 */
export function previewCardNumbers(state, uid, targetUid = null) {
  const card = state.cards[uid];
  const def = getCardDef(card.id, card.up);
  const target = targetUid ? enemyByUid(state, targetUid) : null;
  const shown = {};
  const base = {};
  (def.fx ?? []).forEach((effect, index) => {
    const printed = effect.n ?? 0;
    base[`n${index}`] = printed;
    shown[`n${index}`] = effect.op === 'attack'
      ? attackHit(effectAmount(state, effect, target), state.player, target, state.tide)
      : effectAmount(state, effect, target);
    base[`h${index}`] = shown[`h${index}`] = effect.hits === 'X' ? 'X' : effect.hits ?? 1;
    (effect.then ?? []).forEach((then, thenIndex) => {
      base[`t${thenIndex}`] = shown[`t${thenIndex}`] = then.n ?? 0;
    });
  });
  const powerEffects = Object.values(def.power ?? {}).find(Array.isArray) ?? [];
  powerEffects.forEach((effect, index) => {
    base[`p${index}`] = effect.n ?? 0;
    shown[`p${index}`] = effect.op === 'attack' ? attackHit(effect.n, state.player, null, state.tide) : effect.n ?? 0;
  });
  (def.inHandAtTurnEnd ?? []).forEach((effect, index) => {
    base[`e${index}`] = shown[`e${index}`] = effect.n ?? 0;
  });
  return { shown, base };
}

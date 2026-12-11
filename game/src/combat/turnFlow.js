// The combat rules engine: (state, action) -> { state, events }. Pure: it clones the state, resolves the action
// through the effect queue in the fixed turn order, and returns the new state with the events the interface
// replays. No DOM, timers, Math.random or Date anywhere below this file.

import { clearQueue, createContext, drainQueue, emit, enqueueAll } from '../core/effectQueue.js';
import { getEnemyDef } from '../data/enemyRoster.js';
import { getKeepsakeDef } from '../data/keepsakes.js';
import { emptyStatuses } from '../data/statusRules.js';
import { applyEffect, burnCard, drawCards, fireTrigger, isAlive } from './cardEffects.js';
import {
  DRAW_PER_TURN, cardDefOf, createCombat, displayFrame, effectiveCost, enemyByUid, livingEnemies, registerPower, removeFromZones,
} from './combatState.js';
import { loseHp } from './damageMath.js';
import { chooseIntent, enterPhaseTwo, intentEffects } from './enemyIntents.js';
import { endOfRoundTide } from './tideCycle.js';

/**
 * Build a combat from the run and play its opening: intents, combat-start triggers, the first turn.
 * `options.frames` attaches a display frame to every event for the interface's playback.
 */
export function startCombat(setup, options = {}) {
  const state = createCombat(setup);
  const ctx = createContext(state, options.frames ? displayFrame : null);
  state.phase = 'player';
  emit(ctx, { type: 'combatStart', enemies: state.enemies.map((enemy) => enemy.uid) });
  for (const enemy of state.enemies) chooseIntent(state, enemy);
  ctx.phaseStep = 'combatStart';
  fireTrigger(ctx, 'onCombatStart');
  resolveQueue(ctx);
  if (!isOver(state)) beginPlayerTurn(ctx);
  return { state, events: ctx.events };
}

/** Apply one player action to a combat. The input state is never changed. */
export function dispatchCombat(state, action, options = {}) {
  const next = structuredClone(state);
  const ctx = createContext(next, options.frames ? displayFrame : null);
  if (next.phase !== 'player') {
    emit(ctx, { type: 'illegal', reason: 'Not your turn' });
    return { state: next, events: ctx.events };
  }
  if (action.type === 'play') playCard(ctx, action.uid, action.target ?? null);
  else if (action.type === 'moor') moorCard(ctx, action.uid);
  else if (action.type === 'endTurn') endPlayerTurn(ctx);
  else throw new Error(`turnFlow: unknown action ${action.type}`);
  return { state: next, events: ctx.events };
}

/** Whether the combat has ended either way. */
export function isOver(state) {
  return state.phase === 'won' || state.phase === 'lost';
}

/** Why a card cannot be played right now, or null when it can (`target` is checked when the card needs one). */
export function playBlocker(state, uid, target = undefined) {
  if (state.phase !== 'player') return 'Not your turn';
  if (!state.zones.hand.includes(uid)) return 'Not in hand';
  const def = cardDefOf(state, uid);
  const cost = effectiveCost(state, uid);
  if (cost === null) return 'Unplayable';
  if (cost !== 'X' && cost > state.energy) return 'Not enough energy';
  if (def.target === 'enemy' && target !== undefined) {
    const enemy = enemyByUid(state, target);
    if (!enemy || !isAlive(enemy)) return 'Choose a living enemy';
  }
  return null;
}

/** Every legal action now: each playable card at each valid target, each moor, and ending the turn. */
export function legalActions(state) {
  if (state.phase !== 'player') return [];
  const actions = [];
  for (const uid of state.zones.hand) {
    if (playBlocker(state, uid) !== null) continue;
    if (cardDefOf(state, uid).target === 'enemy') {
      for (const enemy of livingEnemies(state)) actions.push({ type: 'play', uid, target: enemy.uid });
    } else {
      actions.push({ type: 'play', uid });
    }
    if (!state.moorUsed) actions.push({ type: 'moor', uid });
  }
  if (!state.moorUsed) {
    for (const uid of state.zones.hand) if (playBlocker(state, uid) !== null) actions.push({ type: 'moor', uid });
  }
  actions.push({ type: 'endTurn' });
  return actions;
}

function resolveQueue(ctx) {
  drainQueue(ctx, applyEffect, checkDeaths);
}

/** After every effect: defeat first (unless a keepsake saves the keeper), then enemy deaths and phase changes, then victory. */
export function checkDeaths(ctx) {
  const { state } = ctx;
  if (isOver(state)) return;
  if (state.player.hp <= 0) {
    const saver = state.keepsakes.find((id) => getKeepsakeDef(id).preventsDefeat && !state.usedOnce.includes(id));
    if (!saver) {
      state.phase = 'lost';
      clearQueue(ctx);
      emit(ctx, { type: 'defeat' });
      return;
    }
    state.player.hp = 1;
    state.usedOnce.push(saver);
    emit(ctx, { type: 'keepsake', id: saver, hook: 'preventDefeat' });
  }
  for (const enemy of state.enemies) {
    if (!enemy.alive) continue;
    if (enemy.hp <= 0) {
      enemy.alive = false;
      enemy.intent = null;
      emit(ctx, { type: 'death', uid: enemy.uid });
      fireTrigger(ctx, 'onEnemyDeath');
    } else if (enemy.phase === 1 && getEnemyDef(enemy.id).phase2 && enemy.hp * 2 <= enemy.maxHp) {
      const onEnter = enterPhaseTwo(state, enemy);
      emit(ctx, { type: 'phaseTwo', uid: enemy.uid, name: enemy.name });
      enqueueAll(ctx, onEnter, { source: enemy.uid });
    }
  }
  if (livingEnemies(state).length === 0) winCombat(ctx);
}

function winCombat(ctx) {
  const { state } = ctx;
  state.phase = 'won';
  clearQueue(ctx);
  emit(ctx, { type: 'victory' });
  for (const id of state.keepsakes) {
    const effects = getKeepsakeDef(id).hooks?.onCombatEnd ?? [];
    if (effects.length > 0) emit(ctx, { type: 'keepsake', id, hook: 'onCombatEnd' });
    for (const effect of effects) applyEffect(ctx, { ...effect, source: 'player', origin: id });
  }
  state.player.guard = 0;
  state.player.statuses = emptyStatuses();
  state.tide = 'high';
  state.tideLock = 0;
  state.moored = null;
  for (const [uid, card] of Object.entries(state.cards)) {
    if (card.temp) removeFromZones(state, uid);
  }
}

function beginPlayerTurn(ctx) {
  const { state } = ctx;
  state.turn += 1;
  state.stats.turns += 1;
  state.phase = 'player';
  state.moorUsed = false;
  state.tideTurnsThisTurn = 0;
  state.flags = { burnedThisTurn: 0, cardsPlayedThisTurn: 0, keepsakeFiredThisTurn: {} };
  emit(ctx, { type: 'turn', turn: state.turn, tide: state.tide });
  state.player.guard = 0;
  ctx.phaseStep = 'turnStart';
  fireTrigger(ctx, 'onTurnStart', true);
  resolveQueue(ctx);
  if (isOver(state)) return;
  if (state.player.statuses.brine > 0) {
    const lost = loseHp(state.player, state.player.statuses.brine);
    state.stats.damageTaken += lost;
    emit(ctx, { type: 'hpLoss', target: 'player', amount: lost, cause: 'brine' });
    state.player.statuses.brine -= 1;
    checkDeaths(ctx);
    if (isOver(state)) return;
  }
  state.energy = state.maxEnergy + state.energyBonus;
  state.energyBonus = 0;
  emit(ctx, { type: 'energyReset', energy: state.energy });
  ctx.phaseStep = 'action';
  const fog = state.player.statuses.fogbound > 0 ? 1 : 0;
  state.player.statuses.fogbound = 0;
  const count = Math.max(0, DRAW_PER_TURN + state.drawBonus - fog);
  state.drawBonus = 0;
  drawCards(ctx, count);
  resolveQueue(ctx);
}

function playCard(ctx, uid, target) {
  const { state } = ctx;
  const def = cardDefOf(state, uid);
  const blocker = playBlocker(state, uid, target ?? undefined);
  if (blocker || (def.target === 'enemy' && !target)) {
    emit(ctx, { type: 'illegal', uid, reason: blocker ?? 'Choose a target' });
    return;
  }
  const cost = effectiveCost(state, uid);
  let x = 0;
  if (cost === 'X') {
    x = state.energy;
    state.energy = 0;
  } else {
    state.energy -= cost;
  }
  removeFromZones(state, uid);
  if (state.moored === uid) state.moored = null;
  state.zones.resolving.push(uid);
  state.stats.cardsPlayed += 1;
  state.flags.cardsPlayedThisTurn += 1;
  emit(ctx, { type: 'play', uid, target, cost: cost === 'X' ? x : cost });
  if (def.type === 'power') registerPower(state, uid);
  enqueueAll(ctx, def.fx ?? [], { source: 'player', chosen: target, cardUid: uid, x });
  if (def.type === 'attack') fireTrigger(ctx, 'onAttackPlayed');
  resolveQueue(ctx);
  removeFromZones(state, uid);
  if (def.type === 'power') {
    state.zones.powers.push(uid);
  } else if (def.burn && !isOver(state)) {
    burnCard(ctx, uid);
    resolveQueue(ctx);
  } else if (def.burn) {
    state.zones.exhaust.push(uid);
  } else {
    state.zones.discard.push(uid);
  }
  if (isOver(state) && state.cards[uid]?.temp) removeFromZones(state, uid);
}

function moorCard(ctx, uid) {
  const { state } = ctx;
  if (state.moorUsed || !state.zones.hand.includes(uid)) {
    emit(ctx, { type: 'illegal', uid, reason: state.moorUsed ? 'Already moored this turn' : 'Not in hand' });
    return;
  }
  state.moored = uid;
  state.moorUsed = true;
  emit(ctx, { type: 'moor', uid });
  fireTrigger(ctx, 'onMoor');
  resolveQueue(ctx);
}

function endPlayerTurn(ctx) {
  const { state } = ctx;
  ctx.phaseStep = 'turnEnd';
  fireTrigger(ctx, 'onTurnEnd');
  for (const uid of state.zones.hand) {
    enqueueAll(ctx, cardDefOf(state, uid).inHandAtTurnEnd ?? [], { source: 'player', cardUid: uid });
  }
  resolveQueue(ctx);
  if (isOver(state)) return;
  ctx.phaseStep = 'action';
  for (const uid of [...state.zones.hand]) {
    if (uid === state.moored) continue;
    removeFromZones(state, uid);
    state.zones.discard.push(uid);
    emit(ctx, { type: 'discard', uid });
  }
  if (state.moored) emit(ctx, { type: 'moorHeld', uid: state.moored });
  state.moored = null;
  state.player.statuses.soaked = Math.max(0, state.player.statuses.soaked - 1);
  state.player.statuses.rusted = Math.max(0, state.player.statuses.rusted - 1);
  runEnemyPhase(ctx);
}

function runEnemyPhase(ctx) {
  const { state } = ctx;
  state.phase = 'enemy';
  emit(ctx, { type: 'enemyPhase' });
  for (const uid of livingEnemies(state).map((enemy) => enemy.uid)) {
    const enemy = enemyByUid(state, uid);
    if (!enemy.alive) continue;
    enemy.guard = 0;
    if (enemy.statuses.brine > 0) {
      const lost = loseHp(enemy, enemy.statuses.brine);
      state.stats.damageDealt += lost;
      emit(ctx, { type: 'hpLoss', target: uid, amount: lost, cause: 'brine' });
      enemy.statuses.brine -= 1;
      checkDeaths(ctx);
      if (isOver(state)) return;
      if (!enemy.alive) continue;
    }
    emit(ctx, { type: 'enemyAct', uid, move: enemy.intent.move });
    enqueueAll(ctx, intentEffects(enemy));
    resolveQueue(ctx);
    if (isOver(state)) return;
    if (!enemy.alive) continue;
    enemy.statuses.soaked = Math.max(0, enemy.statuses.soaked - 1);
    enemy.statuses.rusted = Math.max(0, enemy.statuses.rusted - 1);
    chooseIntent(state, enemy);
    emit(ctx, { type: 'intent', uid, move: enemy.intent.move });
  }
  if (endOfRoundTide(state)) {
    emit(ctx, { type: 'tide', tide: state.tide, cause: 'round' });
    fireTrigger(ctx, 'onTideTurn');
    resolveQueue(ctx);
    if (isOver(state)) return;
  } else {
    emit(ctx, { type: 'tideHeld', tide: state.tide, rounds: state.tideLock });
  }
  beginPlayerTurn(ctx);
}

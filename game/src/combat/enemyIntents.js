// Enemy intentions: choosing the next move from a move table (weights, cooldowns, no three in a row,
// HP / tide / ally conditions, scripted openers and fixed cycles), turning a move into queued effects, and
// the preview the intent flag shows, computed with the same damage function the attack resolves with.

import { weightedPick } from '../core/seededRandom.js';
import { activeMoves, activePattern, getEnemyDef } from '../data/enemyRoster.js';
import { attackHit, previewHpLoss } from './damageMath.js';
import { forecastTide } from './tideCycle.js';
import { BOARD_LIMIT, livingEnemies } from './combatState.js';

/** Whether `move` may be picked now under its conditions, cooldown and the no-three-in-a-row rule. */
export function moveAllowed(state, enemy, moveId, move, tide) {
  if (move.tide && move.tide !== tide) return false;
  if (move.hpBelow !== undefined && enemy.hp > enemy.maxHp * move.hpBelow) return false;
  if (move.hpAbove !== undefined && enemy.hp <= enemy.maxHp * move.hpAbove) return false;
  const allies = livingEnemies(state).filter((other) => other !== enemy).length;
  if (move.alliesAtMost !== undefined && allies > move.alliesAtMost) return false;
  if (move.alliesAtLeast !== undefined && allies < move.alliesAtLeast) return false;
  if (move.cooldown && enemy.lastUsed[moveId] !== undefined && enemy.turnIndex - enemy.lastUsed[moveId] <= move.cooldown) return false;
  const history = enemy.history;
  if (history.length >= 2 && history.at(-1) === moveId && history.at(-2) === moveId) return false;
  return true;
}

/**
 * Pick and set the enemy's next intent. The tide that matters is the one it will act in: the forecast while
 * enemies are acting (the round flips before it acts again), the current tide otherwise.
 */
export function chooseIntent(state, enemy) {
  const def = getEnemyDef(enemy.id);
  const moves = activeMoves(enemy);
  const pattern = activePattern(enemy);
  const tide = state.phase === 'enemy' ? forecastTide(state) : state.tide;
  let moveId = null;
  if (pattern) {
    moveId = pattern[enemy.patternIndex % pattern.length];
    enemy.patternIndex += 1;
  } else if (enemy.phase === 1 && def.opener && enemy.turnIndex < def.opener.length) {
    moveId = def.opener[enemy.turnIndex];
  } else {
    const entries = Object.entries(moves).map(([id, move]) => ({ id, move, weight: move.weight ?? 1 }));
    const allowed = entries.filter((entry) => moveAllowed(state, enemy, entry.id, entry.move, tide));
    const picked = weightedPick(state.rng, 'enemy', allowed.length > 0 ? allowed : entries);
    moveId = picked.id;
  }
  enemy.intent = { move: moveId };
  enemy.history.push(moveId);
  if (enemy.history.length > 6) enemy.history.shift();
  enemy.lastUsed[moveId] = enemy.turnIndex;
  enemy.turnIndex += 1;
  return moveId;
}

/** The move behind the enemy's current intent. */
export function currentMove(enemy) {
  return activeMoves(enemy)[enemy.intent.move];
}

/** The effects the shown intent resolves into, in order, sourced from the enemy. */
export function intentEffects(enemy) {
  const move = currentMove(enemy);
  const effects = [];
  if (move.dmg) effects.push({ op: 'attack', n: move.dmg, hits: move.hits ?? 1, to: 'player', pierce: Boolean(move.pierce) });
  for (const effect of move.fx ?? []) effects.push(effect);
  return effects.map((effect) => ({ ...effect, source: enemy.uid }));
}

/** The intent kinds a move shows as flags, primary first: attack, guard, buff, debuff, summon, charging. */
export function intentKinds(move) {
  return move.intent.split('+');
}

/**
 * What the intent flag shows right now: kinds, per-hit damage through the damage function at the current
 * tide and statuses, hits, the HP the player would lose, and for a charging move the hit it is winding up.
 */
export function previewIntent(state, enemy) {
  const move = currentMove(enemy);
  const preview = {
    move: enemy.intent.move, kinds: intentKinds(move), damage: null, hits: 1, hpLoss: 0, guard: 0, note: null, next: null, pierce: Boolean(move.pierce),
  };
  preview.guard = (move.fx ?? []).filter((effect) => effect.op === 'guard').reduce((sum, effect) => sum + (effect.n ?? 0), 0);
  if (move.dmg) {
    preview.damage = attackHit(move.dmg, enemy, state.player, state.tide);
    preview.hits = move.hits ?? 1;
    preview.hpLoss = previewHpLoss(state.player, preview.damage, preview.hits, preview.pierce);
    if (preview.pierce) preview.note = 'ignores Guard';
  }
  if (preview.kinds.includes('summon')) {
    const room = BOARD_LIMIT - livingEnemies(state).length;
    if (room <= 0) preview.note = 'board full';
  }
  if (move.next) {
    const nextMove = activeMoves(enemy)[move.next];
    preview.next = {
      move: move.next, damage: attackHit(nextMove.dmg, enemy, state.player, forecastTide(state)), hits: nextMove.hits ?? 1, pierce: Boolean(nextMove.pierce),
    };
  }
  return preview;
}

/** Enter phase 2 at half HP: swap tables and traits, and re-pick the intent if its move no longer exists. */
export function enterPhaseTwo(state, enemy) {
  const def = getEnemyDef(enemy.id);
  enemy.phase = 2;
  enemy.name = def.phase2.name ?? enemy.name;
  enemy.traits = [...(def.phase2.traits ?? enemy.traits)];
  if (!activeMoves(enemy)[enemy.intent?.move]) {
    enemy.patternIndex = 0;
    chooseIntent(state, enemy);
  }
  return def.phase2.onEnter ?? [];
}

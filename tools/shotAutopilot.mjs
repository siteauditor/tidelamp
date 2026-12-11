// A plain autopilot for screenshot runs. decide(run) picks the next run action; keysFor(run, action) turns it
// into the real key presses the game takes for that action. The seed search dispatches the actions directly
// in Node; the Chrome scenes press the keys, so both reach the same table from the same seed.

import { legalActions } from '../game/src/combat/turnFlow.js';
import { livingEnemies } from '../game/src/combat/combatState.js';
import { getCardDef } from '../game/src/data/cardLibrary.js';
import { activeMoves } from '../game/src/data/enemyRoster.js';
import { reachableNodes, chartNode } from '../game/src/run/runState.js';

/** The next action for a run, or null when the run is over. */
export function decide(run) {
  if (run.phase === 'chart') {
    const open = reachableNodes(run);
    const fight = open.find((id) => chartNode(run, id).room === 'fight');
    return { type: 'travel', node: fight ?? open[0] };
  }
  if (run.phase === 'combat') {
    const state = run.combat;
    const plays = legalActions(state).filter((action) => action.type === 'play');
    if (plays.length === 0) {
      const keep = state.zones.hand.find((uid) => getCardDef(state.cards[uid].id, state.cards[uid].up).type === 'attack');
      if (!state.moorUsed && keep) return { type: 'combat', action: { type: 'moor', uid: keep } };
      return { type: 'combat', action: { type: 'endTurn' } };
    }
    const weakest = [...livingEnemies(state)].sort((a, b) => a.hp - b.hp)[0];
    const preferred = plays.find((action) => !action.target || action.target === weakest?.uid);
    return { type: 'combat', action: preferred };
  }
  if (run.phase === 'reward') {
    if (run.spoils.cards.length > 0 && !run.spoils.taken.card) return { type: 'takeCard', index: 0 };
    if (run.spoils.keepsake && !run.spoils.taken.keepsake) return { type: 'takeKeepsake' };
    return { type: 'leave' };
  }
  if (run.phase === 'rest') return { type: 'restHeal' };
  return null;
}

/** Key presses that perform an action on the screen the run is showing. */
export function keysFor(run, action) {
  if (action.type === 'travel') {
    const index = reachableNodes(run).indexOf(action.node);
    return [String(index + 1), 'Enter'];
  }
  if (action.type === 'combat') {
    const inner = action.action;
    if (inner.type === 'endTurn') return ['e'];
    const state = run.combat;
    if (inner.type === 'moor') return [String(state.zones.hand.indexOf(inner.uid) + 1), 'm'];
    const keys = [String(state.zones.hand.indexOf(inner.uid) + 1)];
    if (inner.target) {
      const order = livingEnemies(state).map((enemy) => enemy.uid);
      for (let step = 0; step < order.indexOf(inner.target); step += 1) keys.push('ArrowRight');
    }
    keys.push('Enter');
    return keys;
  }
  if (action.type === 'takeCard') return [String(action.index + 1)];
  if (action.type === 'takeKeepsake') return ['k'];
  if (action.type === 'leave') return ['Enter'];
  if (action.type === 'restHeal') return ['1'];
  return [];
}

/** Whether a combat state is a good cover: three enemies, three different intents, turn 2, two attacks in hand. */
export function isCoverMoment(run) {
  const state = run.combat;
  if (run.phase !== 'combat' || state.turn < 2 || state.phase !== 'player' || state.energy !== state.maxEnergy) return false;
  const living = livingEnemies(state);
  if (living.length !== 3) return false;
  const kinds = new Set(living.map((enemy) => enemy.intent && getEnemyMoveKind(enemy)));
  const attacks = state.zones.hand.filter((uid) => getCardDef(state.cards[uid].id, state.cards[uid].up).type === 'attack');
  const unguarded = living.filter((enemy) => enemy.guard === 0 && enemy.hp >= 14).length;
  return kinds.size === 3 && attacks.length >= 2 && state.zones.hand.length >= 6 && unguarded >= 1;
}

function getEnemyMoveKind(enemy) {
  return activeMoves(enemy)[enemy.intent.move].intent.split('+')[0];
}

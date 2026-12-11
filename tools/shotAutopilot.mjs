// A plain autopilot for screenshot runs. decide(run) picks the next run action (botDriver(seed) gives one that
// plays every screen as the generalist bot); keysFor(run, action) turns it into the real key presses the game
// takes for that action. The seed search dispatches the actions directly
// in Node; the Chrome scenes press the keys, so both reach the same table from the same seed.

import { legalActions } from '../game/src/combat/turnFlow.js';
import { livingEnemies } from '../game/src/combat/combatState.js';
import { canUpgrade, getCardDef } from '../game/src/data/cardLibrary.js';
import { botRunAction, makeBot } from './runBots.mjs';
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
  if (action.type === 'takeKeepsake') return action.index ? [String(7 + action.index)] : ['k'];
  if (action.type === 'takePearls') return ['p'];
  if (action.type === 'skipCards') return ['s'];
  if (action.type === 'leave') return ['Enter'];
  if (action.type === 'restHeal') return ['1'];
  if (action.type === 'restUpgrade') return ['2', ...pickKeys(run, 'upgrade', action.index)];
  if (action.type === 'pickCard') return pickKeys(run, run.pick.kind, action.index);
  if (action.type === 'buyCard') return [String(action.index + 1)];
  if (action.type === 'buyKeepsake') return [String(action.index + 6)];
  if (action.type === 'buyRemoval') return ['r'];
  if (action.type === 'eventChoice') return [String(action.index + 1)];
  if (action.type === 'nextAct') return ['Enter'];
  if (action.type === 'abandon') return ['Escape', 'a', 'y'];
  return [];
}

/** A decide() that plays every screen of the run as the simulator's generalist bot does, from the run's seed. */
export function botDriver(seed) {
  const bot = makeBot('generalist', String(seed));
  return (run) => botRunAction(run, bot);
}

/**
 * Keys that choose deck card `deckIndex` in the deck viewer's pick grid. In a pick every card has its own cell,
 * sorted by id (upgrades list only cards that can still be upgraded); 1 to 9 pick directly, arrows reach the rest.
 */
function pickKeys(run, kind, deckIndex) {
  const position = pickPosition(run, kind, deckIndex);
  if (position < 9) return [String(position + 1)];
  return [...Array(position + 1).fill('ArrowRight'), 'Enter'];
}

/** The cell a deck card occupies in the deck viewer's pick grid. */
export function pickPosition(run, kind, deckIndex) {
  let entries = run.deck.map((card, index) => ({ ...card, index }));
  if (kind === 'upgrade') entries = entries.filter((entry) => !entry.up && canUpgrade(entry.id));
  entries.sort((a, b) => a.id.localeCompare(b.id));
  return entries.findIndex((entry) => entry.index === deckIndex);
}

/** The act 3 boss on turn 3 or later at the top of the keeper's turn, with powers and statuses showing on both sides. */
export function isFinalBossMoment(run) {
  const state = run.combat;
  if (run.phase !== 'combat' || run.act !== 3 || run.room?.type !== 'boss') return false;
  if (state.turn < 3 || state.phase !== 'player' || state.energy !== state.maxEnergy) return false;
  const statuses = (fighter) => Object.values(fighter.statuses ?? {}).filter((n) => n > 0).length;
  return state.powers.length > 0 && statuses(state.player) >= 1 && state.enemies.some((enemy) => enemy.hp > 0 && statuses(enemy) >= 1);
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

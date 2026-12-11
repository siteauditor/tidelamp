// The invariants every state of a run must keep, checked by the fuzz test after every action. Each check
// throws an Error naming the rule and where it broke, so a failing seed can be replayed and inspected.

import { ZONES } from '../../game/src/combat/combatState.js';
import { legalActions } from '../../game/src/combat/turnFlow.js';
import { activeMoves } from '../../game/src/data/enemyRoster.js';
import { getCardDef } from '../../game/src/data/cardLibrary.js';
import { getKeepsakeDef } from '../../game/src/data/keepsakes.js';
import { runOver } from '../../game/src/run/runState.js';

/** Most events one action may produce; past this the queue is assumed to be looping. */
export const EVENT_LIMIT = 3000;

function fail(rule, detail) {
  throw new Error(`invariant broken: ${rule}${detail ? ` (${detail})` : ''}`);
}

/** No NaN, Infinity or undefined anywhere in a plain-data state. */
export function assertPlainNumbers(value, path = 'run') {
  if (value === undefined) fail('no undefined in state', path);
  if (typeof value === 'number' && !Number.isFinite(value)) fail('no NaN or Infinity in state', `${path} = ${value}`);
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) assertPlainNumbers(child, `${path}.${key}`);
  }
}

/** Every card is in exactly one zone; the deck's cards are all there; nothing is left resolving between actions. */
export function assertCardsConserved(run, combat) {
  const seen = new Map();
  for (const zone of ZONES) {
    for (const uid of combat.zones[zone]) {
      if (!combat.cards[uid]) fail('zones hold only known cards', `${uid} in ${zone}`);
      if (seen.has(uid)) fail('a card is in one zone only', `${uid} in ${seen.get(uid)} and ${zone}`);
      seen.set(uid, zone);
    }
  }
  if (combat.zones.resolving.length > 0) fail('nothing resolving between actions', combat.zones.resolving.join(','));
  const ongoing = combat.phase === 'player' || combat.phase === 'enemy';
  const kept = Object.entries(combat.cards).filter(([, card]) => !card.temp);
  if (ongoing) {
    for (const [uid] of kept) if (!seen.has(uid)) fail('every deck card is in a zone', uid);
    if (kept.length !== run.deck.length) fail('combat holds the run deck', `${kept.length} cards for a deck of ${run.deck.length}`);
  }
}

/** HP, energy and pearls stay in range; every living enemy shows an intent its table knows. */
export function assertBounds(run) {
  if (run.hp < 0 || run.hp > run.maxHp) fail('run HP within 0 and max', `${run.hp}/${run.maxHp}`);
  if (run.pearls < 0) fail('pearls not negative', run.pearls);
  for (const card of run.deck) getCardDef(card.id, card.up);
  for (const id of run.keepsakes) getKeepsakeDef(id);
  const combat = run.combat;
  if (!combat || run.phase !== 'combat') return;
  const { player } = combat;
  if (player.hp < 0 || player.hp > player.maxHp) fail('keeper HP within 0 and max', `${player.hp}/${player.maxHp}`);
  if (player.guard < 0) fail('Guard not negative', player.guard);
  if (combat.energy < 0) fail('energy not negative', combat.energy);
  for (const [status, amount] of Object.entries(player.statuses)) if (amount < 0) fail('statuses not negative', `${status} ${amount}`);
  for (const enemy of combat.enemies) {
    if (enemy.hp < 0 || enemy.hp > enemy.maxHp) fail('enemy HP within 0 and max', `${enemy.id} ${enemy.hp}/${enemy.maxHp}`);
    if (!enemy.alive) continue;
    if (!enemy.intent || !activeMoves(enemy)[enemy.intent.move]) fail('every living enemy has an intent', `${enemy.id} ${JSON.stringify(enemy.intent)}`);
    for (const [status, amount] of Object.entries(enemy.statuses)) if (amount < 0) fail('statuses not negative', `${enemy.id} ${status} ${amount}`);
  }
  if (combat.enemies.filter((enemy) => enemy.alive).length > 4) fail('board limit of 4 enemies');
  assertCardsConserved(run, combat);
}

/** While the run goes on, the keeper has something legal to do. */
export function assertLegalActionExists(run) {
  if (runOver(run)) return;
  if (run.phase === 'combat') {
    if (run.combat.phase !== 'player') fail('a combat waits on the keeper between actions', run.combat.phase);
    if (!legalActions(run.combat).some((action) => action.type === 'endTurn')) fail('ending the turn is always legal');
  }
}

/** Every check, after one action and its result. */
export function assertRunInvariants(run, result) {
  if (result.events.length > EVENT_LIMIT) fail('the queue drains in bounded steps', `${result.events.length} events`);
  if (result.events.some((event) => event.type === 'illegal')) fail('bots only take legal actions', JSON.stringify(result.events.find((event) => event.type === 'illegal')));
  assertPlainNumbers(run);
  assertBounds(run);
  assertLegalActionExists(run);
}

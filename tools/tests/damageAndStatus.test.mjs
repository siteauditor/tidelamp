// Table tests for the one damage function, Guard absorption, direct HP loss, and every status through the engine.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { absorbWithGuard, attackHit, loseHp, previewHpLoss, tideTraitFactor } from '../../game/src/combat/damageMath.js';
import { act, playId, setupCombat, types } from './combatFixtures.mjs';

const fighter = (statuses = {}, traits = []) => ({ statuses: { kindle: 0, rusted: 0, soaked: 0, ...statuses }, traits });

test('attackHit follows floor((base + Kindle) x Rusted x Soaked x tide trait), never below 0', () => {
  const rows = [
    // base, attacker, target, tide, expected
    [6, fighter(), fighter(), 'high', 6],
    [6, fighter({ kindle: 2 }), fighter(), 'high', 8],
    [6, fighter({ rusted: 1 }), fighter(), 'high', 4],
    [6, fighter(), fighter({ soaked: 1 }), 'high', 9],
    [6, fighter({ rusted: 2 }), fighter({ soaked: 3 }), 'low', 6],
    [8, fighter(), fighter({}, ['submerged']), 'high', 6],
    [8, fighter(), fighter({}, ['submerged']), 'low', 8],
    [7, fighter(), fighter({}, ['stranded']), 'low', 10],
    [7, fighter(), fighter({}, ['stranded']), 'high', 7],
    [4, fighter({}, ['swell']), fighter(), 'high', 5],
    [4, fighter({}, ['swell']), fighter(), 'low', 4],
    [6, fighter({ kindle: 2 }), fighter({ soaked: 1 }, ['submerged']), 'high', 9],
    [6, fighter({ kindle: 2, rusted: 1 }), fighter({ soaked: 1 }, ['submerged']), 'high', 6],
    [0, fighter(), fighter(), 'high', 0],
    [3, fighter({ kindle: -5 }), fighter(), 'high', 0],
  ];
  for (const [base, attacker, target, tide, expected] of rows) {
    assert.equal(attackHit(base, attacker, target, tide), expected, `${base} ${JSON.stringify(attacker)} -> ${JSON.stringify(target)} at ${tide}`);
  }
});

test('tide traits combine multiplicatively', () => {
  assert.equal(tideTraitFactor(fighter({}, ['swell']), fighter({}, ['submerged']), 'high'), 0.75 * 1.25);
  assert.equal(tideTraitFactor(fighter({}, ['swell']), fighter({}, ['stranded']), 'low'), 1.5);
});

test('Guard absorbs attack damage first; loseHp ignores Guard', () => {
  const target = { hp: 20, guard: 5 };
  assert.deepEqual(absorbWithGuard(target, 8), { blocked: 5, lost: 3 });
  assert.deepEqual(target, { hp: 17, guard: 0 });
  const other = { hp: 10, guard: 9 };
  assert.equal(loseHp(other, 4), 4);
  assert.deepEqual(other, { hp: 6, guard: 9 });
  assert.equal(loseHp(other, 50), 6, 'cannot lose more than it has');
  assert.equal(previewHpLoss({ hp: 10, guard: 4 }, 5, 3), 10, 'multi-hit preview stops at death');
  assert.equal(previewHpLoss({ hp: 30, guard: 4 }, 5, 2), 6);
});

test('Guard: the player\'s clears at the start of their turn, an enemy\'s at the start of its action', () => {
  const { state } = setupCombat({ hand: ['shellGuard'], enemies: ['wreckCrab'], intents: ['hunker'], enemyHp: [30] });
  let next = playId(state, 'shellGuard').state;
  assert.equal(next.player.guard, 5);
  next = act(next, { type: 'endTurn' }).state;
  assert.equal(next.player.guard, 0, 'player Guard cleared at turn start');
  assert.equal(next.enemies[0].guard, 8, 'enemy Guard from its action stays through the player turn');
  next.enemies[0].intent = { move: 'pinch' };
  next = act(next, { type: 'endTurn' }).state;
  assert.equal(next.enemies[0].guard, 0, 'enemy Guard cleared when it acts again');
});

test('Soaked and Rusted amplify and weaken, and fade by 1 at the end of their owner\'s turn', () => {
  const { state } = setupCombat({ hand: ['oarStrike'], enemies: ['brineLeech'], enemyHp: [40], intents: ['coil'], player: { statuses: { rusted: 2, soaked: 1 } } });
  state.enemies[0].statuses.soaked = 2;
  const played = playId(state, 'oarStrike', 0).state;
  assert.equal(played.enemies[0].hp, 40 - Math.floor(6 * 0.75 * 1.5));
  const ended = act(played, { type: 'endTurn' }).state;
  assert.equal(ended.player.statuses.rusted, 1);
  assert.equal(ended.player.statuses.soaked, 0);
  assert.equal(ended.enemies[0].statuses.soaked, 1, 'enemy Soaked fades after its own action');
});

test('Brine: loses that much HP at its owner\'s turn start ignoring Guard, then drops by 1', () => {
  const { state } = setupCombat({ enemies: ['wreckCrab'], enemyHp: [30], intents: ['hunker'], player: { statuses: { brine: 3 }, guard: 10 } });
  state.enemies[0].statuses.brine = 4;
  state.enemies[0].guard = 6;
  const { state: next, events } = act(state, { type: 'endTurn' });
  assert.equal(next.enemies[0].hp, 26, 'enemy Brine ignores its Guard');
  assert.equal(next.enemies[0].statuses.brine, 3);
  assert.equal(next.player.hp, 69);
  assert.equal(next.player.statuses.brine, 2);
  assert.ok(events.some((event) => event.type === 'hpLoss' && event.cause === 'brine' && event.target === 'player'));
});

test('Kindle adds flat damage to every hit of a multi-hit attack', () => {
  const { state } = setupCombat({ hand: ['ripCurrent'], enemies: ['brineLeech'], enemyHp: [40], tide: 'low', player: { statuses: { kindle: 2 } } });
  const next = playId(state, 'ripCurrent', 0).state;
  assert.equal(next.enemies[0].hp, 40 - 2 * (3 + 2));
});

test('Barnacled deals damage back per hit taken, absorbed by the attacker\'s Guard', () => {
  const { state } = setupCombat({ hand: ['ripCurrent'], enemies: ['brineLeech'], enemyHp: [40], tide: 'low', player: { guard: 4 } });
  state.enemies[0].statuses.barnacled = 3;
  const { state: next, events } = playId(state, 'ripCurrent', 0);
  assert.equal(next.player.guard, 0);
  assert.equal(next.player.hp, 72 - 2, 'two hits x 3 back = 6, 4 absorbed by Guard');
  assert.equal(events.filter((event) => event.retaliation).length, 2);
});

test('Fogbound: the player draws one fewer card next turn, then it is removed', () => {
  const { state } = setupCombat({ draw: Array(8).fill('oarStrike'), enemies: ['wreckCrab'], intents: ['hunker'], player: { statuses: { fogbound: 1 } } });
  const next = act(state, { type: 'endTurn' }).state;
  assert.equal(next.zones.hand.length, 4);
  assert.equal(next.player.statuses.fogbound, 0);
  const later = act(next, { type: 'endTurn' }).state;
  assert.equal(later.zones.hand.length, 5);
});

test('every enemy attack event reports amount = blocked + lost when not overkilling', () => {
  const { state } = setupCombat({ enemies: ['gullWraith'], intents: ['dive'], player: { guard: 3 } });
  const { events } = act(state, { type: 'endTurn' });
  for (const event of events.filter((candidate) => candidate.type === 'hit')) assert.equal(event.amount, event.blocked + event.lost);
  assert.ok(types(events).includes('enemyAct'));
});

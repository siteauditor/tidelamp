// Turn order, the effect queue, the tide cycle and Moor, as the rules engine specification fixes them.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startCombat, legalActions } from '../../game/src/combat/turnFlow.js';
import { createStreams } from '../../game/src/core/seededRandom.js';
import { forecastTide } from '../../game/src/combat/tideCycle.js';
import { STARTING_DECK } from '../../game/src/data/cardLibrary.js';
import { act, idsIn, playId, setupCombat, types } from './combatFixtures.mjs';

test('a combat opens on turn 1 at high tide with 3 energy, 5 cards and an intent on every enemy', () => {
  const { state } = startCombat({
    deck: STARTING_DECK.map((id) => ({ id, up: false })), keepsakes: ['tinLantern'], hp: 72, maxHp: 72,
    encounter: ['wreckCrab', 'gullWraith', 'kelpStrangler'], rng: createStreams('open'),
  });
  assert.equal(state.turn, 1);
  assert.equal(state.tide, 'high');
  assert.equal(state.energy, 3);
  assert.equal(state.zones.hand.length, 5);
  assert.equal(state.zones.draw.length, 5);
  assert.ok(state.enemies.every((enemy) => enemy.intent && enemy.intent.move));
  assert.equal(state.enemies[0].intent.move, 'pinch', 'scripted opener');
  assert.equal(state.enemies[2].intent.move, 'grow', 'scripted opener');
});

test('turn start runs: Guard cleared, keepsakes then powers, Brine, energy, draw', () => {
  const { state } = setupCombat({
    draw: Array(6).fill('oarStrike'), powers: ['tidepool'], enemies: ['wreckCrab'], intents: ['hunker'],
    player: { guard: 9, statuses: { brine: 2 } },
  });
  const { state: next, events } = act(state, { type: 'endTurn' });
  const start = events.slice(events.findIndex((event) => event.type === 'turn'));
  assert.deepEqual(types(start).slice(0, 4), ['turn', 'guard', 'hpLoss', 'energyReset']);
  assert.equal(start[1].amount, 6, 'Tidepool at the new LOW tide');
  assert.ok(types(start).slice(4).every((type) => type === 'draw'));
  assert.equal(next.player.guard, 6, 'old Guard cleared before the power added new Guard');
  assert.equal(next.player.hp, 70);
  assert.equal(next.energy, 3);
});

test('playing a card pays energy, resolves effects in listed order, then moves the card', () => {
  const { state } = setupCombat({ hand: ['crestbreaker', 'flareShot', 'moonpull'], enemies: ['brineLeech'], enemyHp: [60], tide: 'high' });
  let { state: next, events } = playId(state, 'crestbreaker', 0);
  assert.equal(next.energy, 2);
  assert.deepEqual(events.filter((event) => event.type === 'hit').map((event) => event.amount), [7, 5], 'base hit then Flow bonus');
  assert.deepEqual(idsIn(next, 'discard'), ['crestbreaker']);
  ({ state: next } = playId(next, 'flareShot', 0));
  assert.deepEqual(idsIn(next, 'exhaust'), ['flareShot'], 'Burn cards go to the Ash pile');
  ({ state: next } = playId(next, 'moonpull'));
  assert.deepEqual(idsIn(next, 'powers'), ['moonpull']);
  assert.equal(next.powers.length, 1);
  assert.equal(next.zones.resolving.length, 0);
});

test('Flow and Ebb bonuses apply only at their tide; King Tide makes both apply', () => {
  const high = playId(setupCombat({ hand: ['driftnet'], enemyHp: [50], tide: 'high' }).state, 'driftnet', 0).state;
  assert.equal(high.player.guard, 0);
  const low = playId(setupCombat({ hand: ['driftnet'], enemyHp: [50], tide: 'low' }).state, 'driftnet', 0).state;
  assert.equal(low.player.guard, 5);
  const king = playId(setupCombat({ hand: ['steamVent'], enemyHp: [50], tide: 'high', powers: ['kingTide'] }).state, 'steamVent', 0).state;
  assert.equal(king.enemies[0].statuses.brine, 3);
  assert.equal(king.enemies[0].statuses.soaked, 2);
});

test('triggered effects are appended behind the card\'s own effects', () => {
  const { state } = setupCombat({ hand: ['tideBell'], draw: ['oarStrike'], powers: ['moonpull'], enemyHp: [50], tide: 'high' });
  const { events } = playId(state, 'tideBell');
  const order = types(events).filter((type) => ['guard', 'tide', 'draw', 'hit'].includes(type));
  assert.deepEqual(order, ['guard', 'tide', 'draw', 'hit']);
});

test('end of turn: hand discarded except the moored card, Soaked and Rusted fade, enemies act, tide flips', () => {
  const { state } = setupCombat({ hand: ['oarStrike', 'shellGuard', 'lowWater'], draw: Array(5).fill('driftnet'), enemies: ['wreckCrab'], intents: ['pinch'], player: { statuses: { soaked: 2, rusted: 1 } } });
  const moored = state.zones.hand[2];
  let next = act(state, { type: 'moor', uid: moored }).state;
  assert.equal(next.moored, moored);
  const { state: after, events } = act(next, { type: 'endTurn' });
  assert.ok(after.zones.hand.includes(moored), 'moored card stays in hand');
  assert.equal(after.moored, null, 'the moor is released for the next turn');
  assert.equal(after.moorUsed, false);
  assert.deepEqual(idsIn(after, 'discard').sort(), ['oarStrike', 'shellGuard']);
  assert.equal(after.tide, 'low');
  assert.equal(after.player.hp, 72 - 9, 'pinch 6 on a keeper still Soaked after their own turn-end fade');
  assert.equal(after.player.statuses.soaked, 1);
  assert.equal(after.player.statuses.rusted, 0);
  assert.ok(types(events).indexOf('enemyAct') < types(events).indexOf('tide'));
});

test('Moor works once per turn', () => {
  const { state } = setupCombat({ hand: ['oarStrike', 'shellGuard'] });
  const next = act(state, { type: 'moor', uid: state.zones.hand[0] }).state;
  const { state: again, events } = act(next, { type: 'moor', uid: next.zones.hand[1] });
  assert.equal(events[0].type, 'illegal');
  assert.equal(again.moored, next.zones.hand[0]);
  assert.ok(!legalActions(again).some((action) => action.type === 'moor'));
});

test('enemies act left to right, then the round ends with the tide flip', () => {
  const { state } = setupCombat({ enemies: ['wreckCrab', 'gullWraith'], intents: ['pinch', 'dive'], tide: 'high' });
  const { events } = act(state, { type: 'endTurn' });
  const acts = events.filter((event) => event.type === 'enemyAct').map((event) => event.uid);
  assert.deepEqual(acts, [state.enemies[0].uid, state.enemies[1].uid]);
  const tideEvent = events.find((event) => event.type === 'tide');
  assert.equal(tideEvent.cause, 'round');
  assert.equal(tideEvent.tide, 'low');
});

test('a tide lock holds the tide through the end of a round and the forecast says so', () => {
  const { state } = setupCombat({ enemies: ['wreckCrab'], intents: ['hunker'], tide: 'high' });
  state.tideLock = 1;
  assert.equal(forecastTide(state), 'high');
  const { state: next, events } = act(state, { type: 'endTurn' });
  assert.equal(next.tide, 'high');
  assert.ok(types(events).includes('tideHeld'));
  assert.equal(forecastTide(next), 'low');
});

test('Wick Trim burns the moored card and pays Kindle; without a moored card it fizzles', () => {
  const { state } = setupCombat({ hand: ['wickTrim', 'shellGuard'] });
  const moored = act(state, { type: 'moor', uid: state.zones.hand[1] }).state;
  const burnt = playId(moored, 'wickTrim').state;
  assert.deepEqual(idsIn(burnt, 'exhaust'), ['shellGuard']);
  assert.equal(burnt.player.statuses.kindle, 2);
  assert.equal(burnt.moored, null);
  const { state: none, events } = playId(setupCombat({ hand: ['wickTrim'] }).state, 'wickTrim');
  assert.equal(none.player.statuses.kindle, 0);
  assert.ok(events.some((event) => event.type === 'fizzle'));
});

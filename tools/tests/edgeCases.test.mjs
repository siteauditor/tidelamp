// Every edge case the rules engine specification lists, each pinned by a test.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { effectiveCost } from '../../game/src/combat/combatState.js';
import { previewIntent } from '../../game/src/combat/enemyIntents.js';
import { legalActions } from '../../game/src/combat/turnFlow.js';
import { act, idsIn, playId, resolveEffects, setupCombat, types } from './combatFixtures.mjs';

test('empty draw pile: the discard is shuffled in with the shuffle stream; both empty: drawing stops', () => {
  const { state } = setupCombat({ discard: ['oarStrike', 'shellGuard', 'lowWater'], hand: ['springTide'] });
  const { state: next, events } = playId(state, 'springTide');
  assert.ok(types(events).includes('shuffle'));
  assert.equal(next.zones.hand.length, 1);
  assert.equal(next.zones.draw.length, 2);
  const { events: dry } = playId(setupCombat({ hand: ['springTide'] }).state, 'springTide');
  assert.ok(types(dry).includes('drawStop'));
});

test('drawing at the hand limit sends the card to discard with an overdraw cue', () => {
  const { state } = setupCombat({ hand: Array(10).fill('shellGuard'), draw: ['oarStrike'] });
  const events = resolveEffects(state, [{ op: 'draw', n: 1, source: 'player' }]);
  assert.deepEqual(types(events), ['overdraw']);
  assert.equal(state.zones.hand.length, 10);
  assert.deepEqual(idsIn(state, 'discard'), ['oarStrike']);
  const below = setupCombat({ hand: [...Array(9).fill('shellGuard'), 'springTide'], draw: ['oarStrike'] });
  const { state: next, events: drawn } = playId(below.state, 'springTide');
  assert.equal(next.zones.hand.length, 10, 'the played card left the hand, so the draw fits');
  assert.equal(drawn.filter((event) => event.type === 'overdraw').length, 0);
});

test('a target that dies before a queued single-target effect makes that effect fizzle', () => {
  const { state } = setupCombat({ hand: ['saltSpray'], enemies: ['brineLeech', 'wreckCrab'], enemyHp: [4, 30] });
  const { state: next, events } = playId(state, 'saltSpray', 0);
  assert.equal(next.enemies[0].alive, false);
  assert.ok(events.some((event) => event.type === 'fizzle' && event.op === 'status'));
  assert.equal(next.enemies[1].statuses.brine, 0);
});

test('random-target effects re-roll among the living', () => {
  for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) {
    const { state } = setupCombat({ hand: ['springTide'], powers: ['moonpull'], enemies: ['brineLeech', 'wreckCrab', 'gullWraith'], enemyHp: [50, 50, 50], seed });
    state.enemies[1].hp = 0;
    state.enemies[1].alive = false;
    const { events } = playId(state, 'springTide');
    const hits = events.filter((event) => event.type === 'hit');
    assert.equal(hits.length, 1);
    assert.notEqual(hits[0].target, state.enemies[1].uid);
  }
});

test('an enemy dying mid multi-hit drops the remaining hits on it', () => {
  const { state } = setupCombat({ hand: ['ripCurrent'], enemies: ['brineLeech', 'wreckCrab'], enemyHp: [3, 30], tide: 'high' });
  const { events } = playId(state, 'ripCurrent', 0);
  assert.equal(events.filter((event) => event.type === 'hit').length, 1);
});

test('the last enemy dying mid-queue clears the queue, fires end-of-combat triggers and resets statuses, Guard and tide', () => {
  const { state } = setupCombat({ hand: ['crestbreaker', 'springTide'], draw: ['spark'], enemies: ['brineLeech'], enemyHp: [7], keepsakes: ['tinLantern'], tide: 'low', hp: 60, player: { guard: 4, statuses: { kindle: 0, soaked: 2 } } });
  state.zones.draw.length = 0;
  const { state: next, events } = playId(state, 'crestbreaker', 0);
  assert.equal(next.phase, 'won');
  assert.equal(types(events).at(-2) === 'victory' || types(events).includes('victory'), true);
  assert.equal(next.player.hp, 65, 'Tin Lantern heals 5 at combat end');
  assert.equal(next.player.guard, 0);
  assert.equal(next.player.statuses.soaked, 0);
  assert.equal(next.tide, 'high');
});

test('player and last enemy dying from the same effect is a defeat, unless a keepsake prevents it', () => {
  const lethal = setupCombat({ hand: ['oarStrike'], enemies: ['brineLeech'], enemyHp: [5], hp: 3 });
  lethal.state.enemies[0].statuses.barnacled = 5;
  const lost = playId(lethal.state, 'oarStrike', 0).state;
  assert.equal(lost.phase, 'lost');
  const saved = setupCombat({ hand: ['oarStrike'], enemies: ['brineLeech'], enemyHp: [5], hp: 3, keepsakes: ['corkFloat'] });
  saved.state.enemies[0].statuses.barnacled = 5;
  const won = playId(saved.state, 'oarStrike', 0).state;
  assert.equal(won.phase, 'won');
  assert.equal(won.player.hp >= 1, true);
  assert.deepEqual(won.usedOnce, ['corkFloat']);
});

test('costs never go below 0, and X-cost cards spend all energy, including 0', () => {
  const { state } = setupCombat({ hand: ['farBeacon'], exhaust: Array(10).fill('spark') });
  assert.equal(effectiveCost(state, state.zones.hand[0]), 0);
  const zero = setupCombat({ hand: ['stormSurge'], enemyHp: [40], energy: 0, tide: 'low' });
  assert.ok(legalActions(zero.state).some((action) => action.type === 'play'));
  const { state: after, events } = playId(zero.state, 'stormSurge', 0);
  assert.equal(after.energy, 0);
  assert.equal(events.filter((event) => event.type === 'hit').length, 0);
  const three = playId(setupCombat({ hand: ['stormSurge'], enemyHp: [80], energy: 3, tide: 'high' }).state, 'stormSurge', 0);
  assert.equal(three.state.energy, 0);
  assert.equal(three.events.filter((event) => event.type === 'hit').length, 4, 'X = 3 plus the Flow hit');
});

test('summons respect the board limit of 4: excess summons fizzle, and the intent says so', () => {
  const { state } = setupCombat({ enemies: ['wreckCrab', 'wreckCrab', 'gullWraith', 'brineLeech'] });
  const events = resolveEffects(state, [{ op: 'summon', enemy: 'hullCrab', source: state.enemies[0].uid }]);
  assert.deepEqual(types(events), ['fizzle']);
  assert.equal(state.enemies.length, 4);
  state.enemies[0].intent = { move: 'pinch' };
  assert.equal(previewIntent(state, state.enemies[0]).note, null);
  const room = setupCombat({ enemies: ['wreckCrab'] });
  resolveEffects(room.state, [{ op: 'summon', enemy: 'hullCrab', count: 2, source: room.state.enemies[0].uid }]);
  assert.equal(room.state.enemies.length, 3);
  assert.ok(room.state.enemies.every((enemy) => enemy.intent));
});

test('a moored card burnt or discarded by an effect loses its moor', () => {
  const { state } = setupCombat({ hand: ['wickTrim', 'oarStrike'] });
  const moored = act(state, { type: 'moor', uid: state.zones.hand[1] }).state;
  const after = playId(moored, 'wickTrim').state;
  assert.equal(after.moored, null);
  assert.equal(after.zones.hand.includes(state.zones.hand[1]), false);
});

test('turning the tide twice in a turn returns to the original tide and fires flip effects twice', () => {
  const { state } = setupCombat({ hand: ['springTide', 'springTide'], draw: ['oarStrike', 'oarStrike'], powers: ['moonpull'], enemyHp: [60], tide: 'high' });
  let { state: next, events } = playId(state, 'springTide');
  let hits = events.filter((event) => event.type === 'hit').length;
  ({ state: next, events } = playId(next, 'springTide'));
  hits += events.filter((event) => event.type === 'hit').length;
  assert.equal(next.tide, 'high');
  assert.equal(next.tideTurnsThisTurn, 2);
  assert.equal(hits, 2);
});

test('unplayable cards and missing targets are refused without changing the combat', () => {
  const { state } = setupCombat({ hand: ['barnacleCrust', 'oarStrike'], energy: 3 });
  const crust = act(state, { type: 'play', uid: state.zones.hand[0] });
  assert.equal(crust.events[0].type, 'illegal');
  const untargeted = act(state, { type: 'play', uid: state.zones.hand[1] });
  assert.equal(untargeted.events[0].reason, 'Choose a target');
  assert.equal(untargeted.state.energy, 3);
  const poor = setupCombat({ hand: ['lanternSwing'], energy: 1 });
  assert.equal(act(poor.state, { type: 'play', uid: poor.state.zones.hand[0], target: poor.state.enemies[0].uid }).events[0].reason, 'Not enough energy');
});

test('Barnacle Crust in hand at the end of the turn costs HP', () => {
  const { state } = setupCombat({ hand: ['barnacleCrust'], intents: ['hunker'] });
  const next = act(state, { type: 'endTurn' }).state;
  assert.equal(next.player.hp, 70);
});

test('cards created during combat are flagged and leave every zone when it ends; the deck is untouched', () => {
  const { state } = setupCombat({ hand: ['lamplight', 'flareShot'], draw: ['oarStrike'], enemies: ['hullCrab'], enemyHp: [10], energy: 3 });
  const made = act(state, { type: 'play', uid: state.zones.hand[0] }).state;
  const spark = made.zones.hand.find((uid) => made.cards[uid].id === 'spark');
  assert.equal(made.cards[spark].temp, true, 'a created card carries the temp flag');
  const flare = made.zones.hand.find((uid) => made.cards[uid].id === 'flareShot');
  const won = act(made, { type: 'play', uid: flare, target: made.enemies[0].uid }).state;
  assert.equal(won.phase, 'won');
  const zoned = Object.values(won.zones).flat();
  assert.ok(!zoned.includes(spark), 'the Spark is gone from every zone');
  assert.deepEqual(zoned.map((uid) => won.cards[uid].id).sort(), ['flareShot', 'lamplight', 'oarStrike'], 'the deck cards all remain');
});

// One golden case per keepsake: the hook it waits on fires on a fixed table, and the change is written out by
// hand. Keepsakes that change the run (max HP, rest, market prices) are checked through the run layer.
//
// The table: the keeper at 50 of 72 HP with 3 energy; one Brine Leech at 200 HP; Oar Strike in hand; five
// Shell Guards to draw. Every number not listed must not move.

import test from 'node:test';
import assert from 'node:assert/strict';
import { KEEPSAKE_IDS } from '../../game/src/data/keepsakes.js';
import { gainKeepsake } from '../../game/src/run/runLedger.js';
import { restHealAmount } from '../../game/src/run/restSite.js';
import { removalPrice, shopDiscount } from '../../game/src/run/shop.js';
import { createRun } from '../../game/src/run/runState.js';
import { changes, fireHook, measure, resolveEffects, setupCombat, types } from './combatFixtures.mjs';

// [keepsake, hook, times fired, tide, expected change, table extras]
const COMBAT_CASES = [
  ['tinLantern', 'onCombatEnd', 1, 'high', { hp: 5 }],
  ['tideTable', 'onTideTurn', 2, 'high', { guard: 3 }],
  ['saltCellar', 'onCombatStart', 1, 'high', { eBrine: 2 }],
  ['conchShell', 'onCombatStart', 1, 'high', { hand: 1 }],
  ['oilFlask', 'onCombatStart', 1, 'high', { hand: 1 }],
  ['gullFeather', 'onCombatStart', 1, 'high', { hand: 2, draw: -2 }],
  ['tinderbox', 'onBurn', 2, 'high', {}],
  ['tinderbox', 'onBurn', 3, 'high', { hand: 1 }],
  ['barnaclePlate', 'onCombatStart', 1, 'high', { pBarnacled: 3 }],
  ['moonCharm', 'onTurnStart', 1, 'high', { bonusEnergy: 1 }],
  ['moonCharm', 'onTurnStart', 1, 'low', {}],
  ['driftglassLens', 'onTurnStart', 1, 'low', { bonusDraw: 1 }],
  ['driftglassLens', 'onTurnStart', 1, 'high', {}],
  ['signalMirror', 'onCombatStart', 1, 'high', { eSoaked: 2 }],
  ['spareWicks', 'onBurn', 1, 'high', { guard: 3 }],
  ['stormGlass', 'onTideTurn', 2, 'high', { energy: 1 }],
  ['anchorStone', 'onTurnEnd', 1, 'high', { guard: 6 }],
  ['anchorStone', 'onTurnEnd', 1, 'high', {}, { guard: 2 }],
];

const PHASE_STEPS = { onCombatStart: 'combatStart', onTurnStart: 'turnStart' };

function table(keepsake, tide, extras = {}) {
  return setupCombat({
    keepsakes: [keepsake], hp: 50, maxHp: 72, tide, enemies: ['brineLeech'], enemyHp: [200],
    hand: ['oarStrike'], draw: ['shellGuard', 'shellGuard', 'shellGuard', 'shellGuard', 'shellGuard'],
    player: { guard: extras.guard ?? 0 },
  }).state;
}

for (const [keepsake, hook, times, tide, expected, extras] of COMBAT_CASES) {
  test(`golden: ${keepsake} (${hook} x${times}, ${tide} tide${extras?.guard ? `, ${extras.guard} Guard` : ''})`, () => {
    const state = table(keepsake, tide, extras);
    const subject = state.enemies[0].uid;
    const before = measure(state, subject);
    for (let index = 0; index < times; index += 1) fireHook(state, hook, PHASE_STEPS[hook] ?? 'action');
    assert.deepEqual(changes(before, measure(state, subject)), expected);
  });
}

test('golden: corkFloat saves the keeper once at 1 HP, then not again', () => {
  const state = table('corkFloat', 'high');
  state.player.hp = 5;
  const source = state.enemies[0].uid;
  const first = resolveEffects(state, [{ op: 'attack', n: 20, to: 'player', source }]);
  assert.equal(state.player.hp, 1);
  assert.ok(first.some((event) => event.type === 'keepsake' && event.id === 'corkFloat'));
  assert.equal(state.phase, 'player');
  const second = resolveEffects(state, [{ op: 'attack', n: 20, to: 'player', source }]);
  assert.ok(types(second).includes('defeat'));
  assert.equal(state.phase, 'lost');
});

test('golden: whaleRib raises max HP by 8 and heals the same on pickup', () => {
  const run = createRun('golden-rib');
  run.hp = 40;
  gainKeepsake(run, 'whaleRib', []);
  assert.deepEqual([run.hp, run.maxHp], [48, 80]);
});

test('golden: starCompass adds 10 to the rest heal', () => {
  const run = createRun('golden-compass');
  const without = restHealAmount(run);
  gainKeepsake(run, 'starCompass', []);
  assert.deepEqual([without, restHealAmount(run)], [22, 32]);
});

test('golden: hagglersKnot takes 25% off market prices', () => {
  const run = createRun('golden-knot');
  assert.equal(removalPrice(run), 75);
  gainKeepsake(run, 'hagglersKnot', []);
  assert.equal(shopDiscount(run), 0.25);
  assert.equal(removalPrice(run), 56);
});

test('golden table covers every keepsake', () => {
  const covered = new Set([...COMBAT_CASES.map(([id]) => id), 'corkFloat', 'whaleRib', 'starCompass', 'hagglersKnot']);
  for (const id of KEEPSAKE_IDS) assert.ok(covered.has(id), `no golden case for ${id}`);
});

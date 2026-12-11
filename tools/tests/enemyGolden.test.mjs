// One golden case per enemy move, hook and phase change: the move resolves against a fixed table and the change
// is written out by hand. Every attack also checks that the intent flag predicted exactly the HP it took.
//
// The table: the keeper at 72 HP with no Guard and no statuses, at low tide (so Swell adds nothing unless the
// case says high); the enemy first, its allies after it. `dmg` is HP the acting enemy lost (negative when it
// healed); o* sums its allies. Every number not listed must not move.

import test from 'node:test';
import assert from 'node:assert/strict';
import { ENEMY_IDS, getEnemyDef } from '../../game/src/data/enemyRoster.js';
import { intentEffects, previewIntent } from '../../game/src/combat/enemyIntents.js';
import { changes, fireHook, measure, resolveEffects, setIntent, setupCombat, act, types } from './combatFixtures.mjs';

const move = (enemy, id, expect, extra = {}) => ({ enemy, move: id, expect, ...extra });

const MOVES = [
  move('wreckCrab', 'pinch', { hp: -6 }),
  move('wreckCrab', 'hunker', { eGuard: 8 }),
  move('wreckCrab', 'scuttle', { hp: -6 }),
  move('gullWraith', 'dive', { hp: -8 }),
  move('gullWraith', 'dive', { hp: -10 }, { tide: 'high' }),
  move('gullWraith', 'shriek', { pFog: 1, pSoaked: 2 }),
  move('gullWraith', 'rake', { hp: -7 }),
  move('gullWraith', 'rake', { hp: -8 }, { tide: 'high' }),
  move('kelpStrangler', 'entangle', { hp: -5, pSoaked: 2 }),
  move('kelpStrangler', 'grow', { eKindle: 2, eGuard: 5 }),
  move('kelpStrangler', 'squeeze', { hp: -9 }),
  move('brineLeech', 'latch', { hp: -4, pBrine: 3 }),
  move('brineLeech', 'siphon', { hp: -6, dmg: -4 }, { hp: [10] }),
  move('brineLeech', 'coil', { eGuard: 9 }),
  move('drownedBosun', 'batten', { hp: -6, eGuard: 8 }),
  move('drownedBosun', 'keelhaul', { hp: -14 }),
  move('drownedBosun', 'bellow', { eKindle: 3 }),
  move('bellDiver', 'toll', { hp: -7, eGuard: 6 }),
  move('bellDiver', 'wind', {}),
  move('bellDiver', 'plunge', { hp: -20 }),
  move('bellDiver', 'clang', { hp: -10, pSoaked: 1 }, { phase: 2 }),
  move('bellDiver', 'clang', { hp: -12, pSoaked: 1 }, { phase: 2, tide: 'high' }),
  move('bellDiver', 'wind', {}, { phase: 2 }),
  move('bellDiver', 'plunge', { hp: -22 }, { phase: 2 }),
  move('bellDiver', 'plunge', { hp: -27 }, { phase: 2, tide: 'high' }),
  move('rustEel', 'bite', { hp: -7, pRusted: 2 }),
  move('rustEel', 'coil', { eGuard: 11 }),
  move('rustEel', 'thrash', { hp: -10 }),
  move('siltSpitter', 'spit', { discard: 2 }),
  move('siltSpitter', 'slap', { hp: -10 }),
  move('siltSpitter', 'gulp', { hp: -6, eGuard: 6 }),
  move('lampMoth', 'flutter', { hp: -6 }),
  move('lampMoth', 'flutter', { hp: -6 }, { tide: 'high' }),
  move('lampMoth', 'dust', { pFog: 1 }),
  move('lampMoth', 'singe', { hp: -6 }),
  move('lampMoth', 'singe', { hp: -7 }, { tide: 'high' }),
  move('barnacleBrute', 'slam', { hp: -12 }),
  move('barnacleBrute', 'crust', { eBarnacled: 2, eGuard: 8 }),
  move('barnacleBrute', 'shove', { hp: -8, pSoaked: 1 }),
  move('harpoonWight', 'reel', { hp: -7, eGuard: 8 }),
  move('harpoonWight', 'aim', {}),
  move('harpoonWight', 'throw', { hp: -14 }, { guard: 10 }),
  move('harpoonWight', 'throw', { hp: -17 }, { tide: 'high' }),
  move('broodHulk', 'hatch', { enemies: 2 }),
  move('broodHulk', 'crush', { hp: -12 }),
  move('broodHulk', 'shelter', { eGuard: 8, oGuard: 8 }, { allies: ['lampMoth'] }),
  move('motherOfHulls', 'brood', { enemies: 2 }),
  move('motherOfHulls', 'encrust', { eBarnacled: 1, discard: 1 }),
  move('motherOfHulls', 'ram', { hp: -11 }),
  move('motherOfHulls', 'bury', { hp: -8, discard: 2 }, { phase: 2 }),
  move('motherOfHulls', 'shellstorm', { hp: -9 }, { phase: 2 }),
  move('motherOfHulls', 'brood', { enemies: 2 }, { phase: 2 }),
  move('hullCrab', 'nip', { hp: -4 }),
  move('hullCrab', 'brace', { eGuard: 5 }),
  move('lanternAngler', 'lure', { eGuard: 10, oGuard: 10 }, { allies: ['lampMoth'] }),
  move('lanternAngler', 'bite', { hp: -11 }),
  move('lanternAngler', 'glare', { pSoaked: 2, pRusted: 1 }),
  move('tideRay', 'reverse', { turns: 1, pSoaked: 2 }),
  move('tideRay', 'sting', { hp: -12 }),
  move('tideRay', 'glide', { hp: -10 }),
  move('choirWisp', 'hymn', { dmg: -8, eKindle: 1, oHp: 8, oKindle: 1 }, { allies: ['wreckCrab'], hp: [20, 10] }),
  move('choirWisp', 'wail', { hp: -7, pFog: 1 }),
  move('choirWisp', 'keen', { hp: -10 }),
  move('moonfish', 'gnash', { hp: -8 }),
  move('moonfish', 'bloat', { eGuard: 12 }),
  move('moonfish', 'lunge', { hp: -12 }),
  move('abyssWarden', 'shell', { eGuard: 22 }),
  move('abyssWarden', 'quake', { hp: -18 }),
  move('abyssWarden', 'grind', { hp: -14 }),
  move('undertow', 'riptide', { turns: 1, pRusted: 1 }),
  move('undertow', 'crash', { hp: -16 }),
  move('undertow', 'crash', { hp: -20 }, { tide: 'high' }),
  move('undertow', 'drag', { hp: -14, pSoaked: 1 }),
  move('undertow', 'stillwater', { lock: 2, eGuard: 12 }),
  move('undertow', 'still', { lock: 1, eGuard: 15 }, { phase: 2 }),
  move('undertow', 'drown', { hp: -16, pSoaked: 2 }, { phase: 2 }),
  move('undertow', 'gather', {}, { phase: 2 }),
  move('undertow', 'heave', { hp: -28 }, { phase: 2 }),
];

// Hooks fire like keepsakes do; a phase change resolves its onEnter effects from the enemy.
const HOOKS = [
  ['barnacleBrute', 'onCombatStart', { eBarnacled: 2 }],
  ['moonfish', 'onTideTurn', { eKindle: 2 }],
];
const PHASE_ENTRIES = [
  ['bellDiver', { eGuard: 10, eKindle: 1 }],
  ['motherOfHulls', { enemies: 2, eBarnacled: 1 }],
  ['undertow', { lock: 1, eKindle: 3 }],
];

function table(entry) {
  const { state } = setupCombat({
    enemies: [entry.enemy, ...(entry.allies ?? [])], enemyHp: entry.hp ?? [], tide: entry.tide ?? 'low', player: { guard: entry.guard ?? 0 },
  });
  const enemy = state.enemies[0];
  if (entry.phase === 2) {
    enemy.phase = 2;
    enemy.traits = [...getEnemyDef(entry.enemy).phase2.traits];
  }
  return { state, enemy };
}

for (const entry of MOVES) {
  const conditions = [entry.phase === 2 && 'phase 2', `${entry.tide ?? 'low'} tide`, entry.guard && `keeper has ${entry.guard} Guard`, entry.allies && `with ${entry.allies.join(', ')}`]
    .filter(Boolean).join(', ');
  test(`golden: ${entry.enemy} ${entry.move} (${conditions})`, () => {
    const { state, enemy } = table(entry);
    setIntent(enemy, entry.move);
    const predicted = previewIntent(state, enemy);
    const before = measure(state, enemy.uid);
    state.phase = 'enemy';
    resolveEffects(state, intentEffects(enemy));
    const moved = withoutHatchlingHp(changes(before, measure(state, enemy.uid)), entry);
    assert.deepEqual(moved, entry.expect);
    assert.equal(predicted.hpLoss, 0 - (moved.hp ?? 0), 'the intent flag predicted a different HP loss');
  });
}

/** Summoned enemies roll their HP: check it lies in their range, then leave it out of the comparison. */
function withoutHatchlingHp(moved, entry) {
  if (!moved.enemies) return moved;
  const summon = getEnemyDef(entry.enemy);
  const fx = [...Object.values(summon.moves), ...Object.values(summon.phase2?.moves ?? {})].flatMap((m) => m.fx ?? []).find((effect) => effect.op === 'summon')
    ?? summon.phase2.onEnter.find((effect) => effect.op === 'summon');
  const [low, high] = getEnemyDef(fx.enemy).hp;
  assert.ok(moved.oHp >= low * moved.enemies && moved.oHp <= high * moved.enemies, `hatchlings rolled ${moved.oHp} HP`);
  const { oHp, ...rest } = moved;
  return rest;
}

for (const [enemyId, hook, expected] of HOOKS) {
  test(`golden: ${enemyId} ${hook} hook`, () => {
    const { state, enemy } = table({ enemy: enemyId });
    const before = measure(state, enemy.uid);
    fireHook(state, hook, hook === 'onCombatStart' ? 'combatStart' : 'action');
    assert.deepEqual(changes(before, measure(state, enemy.uid)), expected);
  });
}

for (const [enemyId, expected] of PHASE_ENTRIES) {
  test(`golden: ${enemyId} entering phase 2`, () => {
    const { state, enemy } = table({ enemy: enemyId });
    const before = measure(state, enemy.uid);
    resolveEffects(state, getEnemyDef(enemyId).phase2.onEnter.map((effect) => ({ ...effect, source: enemy.uid })));
    assert.deepEqual(withoutHatchlingHp(changes(before, measure(state, enemy.uid)), { enemy: enemyId }), expected);
  });
}

test('a boss crosses into phase 2 at half HP: new name, traits, table and its onEnter effects', () => {
  const { state } = setupCombat({ enemies: ['bellDiver'], hand: ['flareShot'], energy: 3 });
  state.enemies[0].hp = 56;
  const { state: after, events } = act(state, { type: 'play', uid: state.zones.hand[0], target: state.enemies[0].uid });
  const boss = after.enemies[0];
  assert.ok(types(events).includes('phaseTwo'));
  assert.equal(boss.hp, 45);
  assert.equal(boss.phase, 2);
  assert.equal(boss.name, 'The Bell Diver, flooded');
  assert.deepEqual(boss.traits, ['swell']);
  assert.equal(boss.guard, 10);
  assert.equal(boss.statuses.kindle, 1);
  assert.ok(['clang', 'wind', 'plunge'].includes(boss.intent.move));
});

test('golden table covers every enemy move, hook and phase change', () => {
  for (const id of ENEMY_IDS) {
    const def = getEnemyDef(id);
    for (const moveId of Object.keys(def.moves)) {
      assert.ok(MOVES.some((entry) => entry.enemy === id && entry.move === moveId && entry.phase !== 2), `no case for ${id} ${moveId}`);
    }
    for (const moveId of Object.keys(def.phase2?.moves ?? {})) {
      assert.ok(MOVES.some((entry) => entry.enemy === id && entry.move === moveId && entry.phase === 2), `no case for ${id} phase 2 ${moveId}`);
    }
    for (const hook of Object.keys(def.hooks ?? {})) assert.ok(HOOKS.some(([enemy, name]) => enemy === id && name === hook), `no case for ${id} ${hook}`);
    if (def.phase2?.onEnter) assert.ok(PHASE_ENTRIES.some(([enemy]) => enemy === id), `no phase case for ${id}`);
  }
});

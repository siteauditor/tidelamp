// One golden case per card, base and upgraded: a fixed table situation, one play, and the exact change it
// makes, written out by hand from the card text. Powers also fire the hook they wait on; a few cards get a
// second case for the tide or condition that changes them.
//
// The table: the keeper at 72 HP with 3 energy; one Brine Leech (no traits) at 200 HP carrying 2 Brine; the
// card in hand beside Oar Strike, Oar Strike and Shell Guard; five Shell Guards to draw; Shell Guard then
// Oar Strike (top) in the discard; two Sparks in the Ash. Every number not listed must not move.

import test from 'node:test';
import assert from 'node:assert/strict';
import { CARD_IDS, getCardDef } from '../../game/src/data/cardLibrary.js';
import { addCardInstance } from '../../game/src/combat/combatState.js';
import { act, changes, fireHook, measure, resolveEffects, setupCombat, types } from './combatFixtures.mjs';

const base = (card, tide, expect, extra = {}) => ({ card, up: false, tide, expect, ...extra });
const plus = (card, tide, expect, extra = {}) => ({ card, up: true, tide, expect, ...extra });
// Most plays: the card leaves the hand for the discard and costs this much.
const spent = (cost) => (cost ? { energy: -cost, hand: -1, discard: 1 } : { hand: -1, discard: 1 });
const burnt = (cost) => (cost ? { energy: -cost, hand: -1, ash: 1 } : { hand: -1, ash: 1 });
const power = (cost) => (cost ? { energy: -cost, hand: -1, powers: 1 } : { hand: -1, powers: 1 });

const CASES = [
  // ---- basics ----
  base('oarStrike', 'high', { ...spent(1), dmg: 6 }),
  plus('oarStrike', 'high', { ...spent(1), dmg: 9 }),
  base('shellGuard', 'high', { ...spent(1), guard: 5 }),
  plus('shellGuard', 'high', { ...spent(1), guard: 8 }),
  base('tideBell', 'high', { energy: -1, hand: 0, draw: -1, discard: 1, guard: 3, turns: 1 }),
  plus('tideBell', 'high', { hand: 0, draw: -1, discard: 1, guard: 3, turns: 1 }),
  base('spark', 'high', { ...burnt(0), dmg: 4 }),
  plus('spark', 'high', { ...burnt(0), dmg: 6 }),
  base('driftwood', 'high', { ...burnt(0), guard: 4 }),
  plus('driftwood', 'high', { ...burnt(0), guard: 6 }),
  base('seafoam', 'high', { ...burnt(0), turns: 1 }),
  plus('seafoam', 'high', { hand: 0, draw: -1, ash: 1, turns: 1 }),
  base('lampOil', 'high', { hand: -1, ash: 1, energy: 1 }),
  plus('lampOil', 'high', { hand: -1, ash: 1, energy: 2 }),
  // Flotsam cannot be played: its case is the end-of-turn effect while it sits in hand.
  base('barnacleCrust', 'high', { hp: -2 }, { inHand: true }),
  plus('barnacleCrust', 'high', { hp: -2 }, { inHand: true }),
  base('silt', 'high', { hand: -1, ash: 1 }, { inHand: true }),
  plus('silt', 'high', { hand: -1, ash: 1 }, { inHand: true }),
  base('wreckScar', 'high', { hp: -1 }, { inHand: true }),
  plus('wreckScar', 'high', { hp: -1 }, { inHand: true }),

  // ---- Surge ----
  base('crestbreaker', 'high', { ...spent(1), dmg: 13 }),
  base('crestbreaker', 'low', { ...spent(1), dmg: 8 }),
  plus('crestbreaker', 'high', { ...spent(1), dmg: 16 }),
  plus('crestbreaker', 'low', { ...spent(1), dmg: 10 }),
  base('ripCurrent', 'high', { ...spent(1), dmg: 12 }),
  base('ripCurrent', 'low', { ...spent(1), dmg: 8 }),
  plus('ripCurrent', 'high', { ...spent(1), dmg: 15 }),
  plus('ripCurrent', 'low', { ...spent(1), dmg: 10 }),
  base('springTide', 'high', { hand: 0, draw: -1, discard: 1, turns: 1 }),
  plus('springTide', 'high', { hand: 1, draw: -2, discard: 1, turns: 1 }),
  base('whitecap', 'high', { ...spent(1), dmg: 8 }),
  base('whitecap', 'low', { ...spent(1), dmg: 5 }),
  plus('whitecap', 'high', { ...spent(1), dmg: 11 }),
  plus('whitecap', 'low', { ...spent(1), dmg: 7 }),
  base('backwash', 'high', { ...spent(1), guard: 7 }),
  base('backwash', 'high', { hand: -1, discard: 1, guard: 7 }, { turnedThisTurn: 1 }),
  plus('backwash', 'high', { ...spent(1), guard: 10 }),
  plus('backwash', 'high', { hand: -1, discard: 1, guard: 10 }, { turnedThisTurn: 1 }),
  base('moonpull', 'high', { ...power(1), dmg: 4 }, { hook: 'onTideTurn' }),
  plus('moonpull', 'high', { ...power(1), dmg: 6 }, { hook: 'onTideTurn' }),
  base('stormSurge', 'high', { ...spent(3), dmg: 24 }),
  base('stormSurge', 'low', { ...spent(3), dmg: 18 }),
  plus('stormSurge', 'high', { ...spent(3), dmg: 32 }),
  plus('stormSurge', 'low', { ...spent(3), dmg: 24 }),
  // The Flow part is checked after the card has turned the tide.
  base('riptideDance', 'high', { ...spent(1), dmg: 5, turns: 1 }),
  base('riptideDance', 'low', { ...spent(1), dmg: 12, turns: 1 }),
  plus('riptideDance', 'high', { ...spent(1), dmg: 7, turns: 1 }),
  plus('riptideDance', 'low', { ...spent(1), dmg: 17, turns: 1 }),
  base('tidalBore', 'high', { ...spent(2), dmg: 11 }),
  base('tidalBore', 'high', { ...spent(2), dmg: 23 }, { turnedThisTurn: 2 }),
  plus('tidalBore', 'high', { ...spent(2), dmg: 14 }),
  plus('tidalBore', 'high', { ...spent(2), dmg: 30 }, { turnedThisTurn: 2 }),
  base('kingTide', 'high', power(2)),
  plus('kingTide', 'high', power(1)),
  base('springMoon', 'high', { energy: -2, hand: 0, draw: -1, powers: 1 }, { hook: 'onTideTurn' }),
  plus('springMoon', 'high', { energy: -1, hand: 0, draw: -1, powers: 1 }, { hook: 'onTideTurn' }),

  // ---- Salvage ----
  base('lowWater', 'high', { ...spent(1), guard: 8 }),
  base('lowWater', 'low', { energy: -1, hand: 0, draw: -1, discard: 1, guard: 8 }),
  plus('lowWater', 'high', { ...spent(1), guard: 11 }),
  plus('lowWater', 'low', { energy: -1, hand: 0, draw: -1, discard: 1, guard: 11 }),
  base('beachcomb', 'high', { hand: 0, discard: -1, ash: 1 }),
  base('beachcomb', 'low', { hand: 0, discard: -1, ash: 1, energy: 1 }),
  plus('beachcomb', 'high', { hand: 0, discard: -1, ash: 1, guard: 3 }),
  plus('beachcomb', 'low', { hand: 0, discard: -1, ash: 1, energy: 1, guard: 3 }),
  base('driftnet', 'high', { ...spent(1), dmg: 7 }),
  base('driftnet', 'low', { ...spent(1), dmg: 7, guard: 5 }),
  plus('driftnet', 'high', { ...spent(1), dmg: 9 }),
  plus('driftnet', 'low', { ...spent(1), dmg: 9, guard: 7 }),
  base('mudflatWall', 'high', { ...spent(2), guard: 12 }),
  base('mudflatWall', 'low', { ...spent(2), guard: 17 }),
  plus('mudflatWall', 'high', { ...spent(2), guard: 16 }),
  plus('mudflatWall', 'low', { ...spent(2), guard: 22 }),
  base('scavenge', 'high', { energy: -1, hand: 1, draw: -2, discard: 1 }),
  base('scavenge', 'low', { energy: -1, hand: 2, draw: -2, discard: 1 }),
  plus('scavenge', 'high', { energy: -1, hand: 1, draw: -2, discard: 1, guard: 3 }),
  plus('scavenge', 'low', { energy: -1, hand: 2, draw: -2, discard: 1, guard: 3 }),
  base('tidepool', 'low', { ...power(1), guard: 7 }, { hook: 'onTurnStart' }),
  base('tidepool', 'high', power(1), { hook: 'onTurnStart' }),
  plus('tidepool', 'low', { ...power(1), guard: 10 }, { hook: 'onTurnStart' }),
  plus('tidepool', 'high', power(1), { hook: 'onTurnStart' }),
  base('flotsamWall', 'high', { ...spent(1), guard: 10 }),
  plus('flotsamWall', 'high', { ...spent(1), guard: 15 }),
  base('ballast', 'high', { ...power(1), guard: 4 }, { hook: 'onTurnEnd' }),
  base('ballast', 'low', { ...power(1), guard: 7 }, { hook: 'onTurnEnd' }),
  plus('ballast', 'high', { ...power(1), guard: 5 }, { hook: 'onTurnEnd' }),
  plus('ballast', 'low', { ...power(1), guard: 9 }, { hook: 'onTurnEnd' }),
  base('driftline', 'high', { hand: 0, draw: -1, discard: 1 }),
  base('driftline', 'low', { hand: 2, draw: -3, discard: 1 }),
  plus('driftline', 'high', { hand: 1, draw: -2, discard: 1 }),
  plus('driftline', 'low', { hand: 3, draw: -4, discard: 1 }),
  base('slackWater', 'high', { ...burnt(1), lock: 2, guard: 9 }),
  plus('slackWater', 'high', { ...burnt(1), lock: 3, guard: 13 }),
  base('seaChest', 'high', { energy: -2, hand: 0, discard: -1, powers: 1 }, { hook: 'onTurnStart' }),
  plus('seaChest', 'high', { energy: -1, hand: 0, discard: -1, powers: 1 }, { hook: 'onTurnStart' }),

  // ---- Brine ----
  base('saltSpray', 'high', { ...spent(1), dmg: 4, eBrine: 3 }),
  plus('saltSpray', 'high', { ...spent(1), dmg: 5, eBrine: 4 }),
  base('drench', 'high', { ...spent(1), eSoaked: 2, eBrine: 2 }),
  plus('drench', 'high', { ...spent(1), eSoaked: 3, eBrine: 3 }),
  base('bilgePump', 'high', { ...spent(1), guard: 4, eBrine: 2 }),
  plus('bilgePump', 'high', { ...spent(1), guard: 6, eBrine: 3 }),
  base('pickling', 'high', { ...spent(1), eBrine: 5 }),
  plus('pickling', 'high', { ...spent(1), eBrine: 7 }),
  base('waterlog', 'high', { ...spent(1), dmg: 7, eSoaked: 1 }),
  plus('waterlog', 'high', { ...spent(1), dmg: 9, eSoaked: 2 }),
  base('brineLash', 'high', { ...spent(1), dmg: 7 }),
  plus('brineLash', 'high', { ...spent(1), dmg: 11 }),
  base('saltWound', 'high', { ...spent(1), eBrine: 2 }),
  plus('saltWound', 'high', { ...spent(0), eBrine: 2 }),
  base('saltSquall', 'high', { ...spent(3), eBrine: 9 }),
  plus('saltSquall', 'high', { ...spent(3), eBrine: 12 }),
  base('corrode', 'high', { ...spent(1), eRusted: 2, eSoaked: 1 }),
  plus('corrode', 'high', { ...spent(1), eRusted: 3, eSoaked: 2 }),
  // Saltmarsh, then a Pickling: 5 Brine becomes 6.
  base('saltmarsh', 'high', { energy: -2, hand: -1, powers: 1, discard: 1, eBrine: 6 }, { thenPlay: 'pickling' }),
  plus('saltmarsh', 'high', { energy: -1, hand: -1, powers: 1, discard: 1, eBrine: 6 }, { thenPlay: 'pickling' }),
  base('brinefall', 'high', { ...spent(1), dmg: 4 }),
  plus('brinefall', 'high', { ...spent(1), dmg: 6 }),

  // ---- Lamp ----
  base('wickTrim', 'high', { hand: -2, discard: 1, ash: 1, kindle: 2 }, { moor: 1 }),
  base('wickTrim', 'high', spent(0)),
  plus('wickTrim', 'high', { hand: -1, draw: -1, discard: 1, ash: 1, kindle: 3 }, { moor: 1 }),
  plus('wickTrim', 'high', spent(0)),
  base('flareShot', 'high', { ...burnt(1), dmg: 11 }),
  plus('flareShot', 'high', { ...burnt(1), dmg: 15 }),
  base('stoke', 'high', { energy: -1, hand: -1, discard: 0, ash: 1, guard: 4, kindle: 1 }),
  plus('stoke', 'high', { energy: -1, hand: -1, discard: 0, ash: 1, guard: 7, kindle: 1 }),
  base('wickSnap', 'high', { ...burnt(0), dmg: 5 }),
  plus('wickSnap', 'high', { ...burnt(0), dmg: 8 }),
  base('lamplight', 'high', { energy: -1, hand: 0, discard: 1, guard: 6 }),
  plus('lamplight', 'high', { energy: -1, hand: 0, discard: 1, guard: 8 }),
  // Wickmaster, then a Wick Snap: 5 damage, and its burn pays 1 Kindle.
  base('wickmaster', 'high', { energy: -1, hand: -1, powers: 1, ash: 1, dmg: 5, kindle: 1 }, { thenPlay: 'wickSnap' }),
  plus('wickmaster', 'high', { hand: -1, powers: 1, ash: 1, dmg: 5, kindle: 1 }, { thenPlay: 'wickSnap' }),
  base('lanternSwing', 'high', { ...spent(2), dmg: 12 }),
  plus('lanternSwing', 'high', { ...spent(2), dmg: 16 }),
  base('lightkeepersOath', 'high', { energy: -2, hand: 0, powers: 1 }, { hook: 'onTurnStart' }),
  plus('lightkeepersOath', 'high', { energy: -1, hand: 0, powers: 1 }, { hook: 'onTurnStart' }),
  // Two cards in the Ash take 1 off its cost of 3.
  base('farBeacon', 'high', { ...burnt(2), dmg: 26 }),
  plus('farBeacon', 'high', { ...burnt(2), dmg: 34 }),
  base('lighthouse', 'high', { ...power(3), dmg: 5 }, { hook: 'onTurnEnd' }),
  plus('lighthouse', 'high', { ...power(2), dmg: 5 }, { hook: 'onTurnEnd' }),

  // ---- crossings ----
  base('wrackline', 'high', { ...spent(1), guard: 5 }),
  base('wrackline', 'low', { ...spent(1), guard: 5, eBrine: 3 }),
  plus('wrackline', 'high', { ...spent(1), guard: 7 }),
  plus('wrackline', 'low', { ...spent(1), guard: 7, eBrine: 4 }),
  base('saltLantern', 'high', { ...spent(1), dmg: 4, eBrine: 2 }),
  base('saltLantern', 'high', { ...spent(1), dmg: 6, eBrine: 4 }, { kindle: 2 }),
  plus('saltLantern', 'high', { ...spent(1), dmg: 6, eBrine: 3 }),
  plus('saltLantern', 'high', { ...spent(1), dmg: 8, eBrine: 5 }, { kindle: 2 }),
  base('steamVent', 'high', { ...spent(1), dmg: 6, eBrine: 3 }),
  base('steamVent', 'low', { ...spent(1), dmg: 6, eSoaked: 2 }),
  plus('steamVent', 'high', { ...spent(1), dmg: 8, eBrine: 4 }),
  plus('steamVent', 'low', { ...spent(1), dmg: 8, eSoaked: 3 }),
  base('lamplitTide', 'high', { ...spent(1), turns: 1, kindle: 1 }),
  plus('lamplitTide', 'high', { ...spent(1), turns: 1, kindle: 1, guard: 5 }),
  base('turnabout', 'high', { energy: -1, hand: 0, discard: -1, ash: 1, turns: 1, guard: 4 }),
  plus('turnabout', 'high', { hand: 0, discard: -1, ash: 1, turns: 1, guard: 6 }),
  base('stormLantern', 'high', { ...spent(2), dmg: 16 }),
  base('stormLantern', 'low', { ...spent(2), dmg: 8 }),
  plus('stormLantern', 'high', { ...spent(2), dmg: 22 }),
  plus('stormLantern', 'low', { ...spent(2), dmg: 11 }),
  // Burns the other three cards: 3 Kindle, 3 draws.
  base('lastLight', 'high', { energy: -1, hand: -1, draw: -3, discard: 1, ash: 3, kindle: 3 }),
  plus('lastLight', 'high', { hand: -1, draw: -3, discard: 1, ash: 3, kindle: 3 }),
];

/** The standard table with the case's card first in hand. */
function table(entry) {
  const { state, uids } = setupCombat({
    hand: [[entry.card, entry.up], 'oarStrike', 'oarStrike', 'shellGuard'],
    draw: ['shellGuard', 'shellGuard', 'shellGuard', 'shellGuard', 'shellGuard'],
    discard: ['shellGuard', 'oarStrike'],
    exhaust: ['spark', 'spark'],
    enemies: ['brineLeech'],
    enemyHp: [200],
    tide: entry.tide,
    player: { statuses: { kindle: entry.kindle ?? 0 } },
  });
  state.enemies[0].statuses.brine = 2;
  state.tideTurnsThisTurn = entry.turnedThisTurn ?? 0;
  if (entry.moor) {
    state.moored = uids.hand[entry.moor];
    state.moorUsed = true;
  }
  return { state, uid: uids.hand[0] };
}

/** Run one golden case and return the change it made. */
function runCase(entry) {
  const { state: start, uid } = table(entry);
  const subject = start.enemies[0].uid;
  const before = measure(start, subject);
  let state = start;
  const def = getCardDef(entry.card, entry.up);
  if (entry.inHand) {
    resolveEffects(state, def.inHandAtTurnEnd.map((effect) => ({ ...effect, source: 'player', cardUid: uid })));
  } else {
    const result = act(state, { type: 'play', uid, target: def.target === 'enemy' ? subject : undefined });
    assert.ok(!types(result.events).includes('illegal'), `${entry.card} was refused`);
    state = result.state;
    if (entry.thenPlay) {
      const next = addCardInstance(state, entry.thenPlay, false, false);
      state.zones.hand.push(next);
      const target = getCardDef(entry.thenPlay).target === 'enemy' ? subject : undefined;
      state = act(state, { type: 'play', uid: next, target }).state;
    }
    if (entry.hook) fireHook(state, entry.hook, entry.hook === 'onTurnStart' ? 'turnStart' : 'action');
  }
  return changes(before, measure(state, subject));
}

for (const entry of CASES) {
  const conditions = [entry.tide, entry.turnedThisTurn && `tide turned ${entry.turnedThisTurn}x`, entry.moor && 'moored card',
    entry.kindle && `${entry.kindle} Kindle`, entry.hook, entry.thenPlay && `then ${entry.thenPlay}`].filter(Boolean).join(', ');
  test(`golden: ${entry.card}${entry.up ? '+' : ''} (${conditions})`, () => {
    const expected = Object.fromEntries(Object.entries(entry.expect).filter(([, value]) => value !== 0));
    assert.deepEqual(runCase(entry), expected);
  });
}

test('golden table covers every card, base and upgraded', () => {
  for (const id of CARD_IDS) {
    for (const up of [false, true]) {
      assert.ok(CASES.some((entry) => entry.card === id && entry.up === up), `no golden case for ${id}${up ? '+' : ''}`);
    }
  }
});

test('flotsam is refused when played', () => {
  for (const id of ['barnacleCrust', 'silt', 'wreckScar']) {
    const { state, uid } = table({ card: id, up: false, tide: 'high' });
    const { events } = act(state, { type: 'play', uid });
    assert.deepEqual(types(events), ['illegal']);
  }
});

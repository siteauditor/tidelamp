// Preview equals result: the number a card face or an intent flag shows is the damage that lands when nothing
// changes in between, across tides, tide traits, Soaked, Rusted, Kindle and Guard.

import test from 'node:test';
import assert from 'node:assert/strict';
import { CARD_IDS, getCardDef } from '../../game/src/data/cardLibrary.js';
import { ENEMY_IDS, getEnemyDef } from '../../game/src/data/enemyRoster.js';
import { previewCardNumbers } from '../../game/src/combat/cardEffects.js';
import { intentEffects, previewIntent } from '../../game/src/combat/enemyIntents.js';
import { act, resolveEffects, setIntent, setupCombat } from './combatFixtures.mjs';

function* grid(axes) {
  const keys = Object.keys(axes);
  const walk = function* (index, picked) {
    if (index === keys.length) {
      yield { ...picked };
      return;
    }
    for (const value of axes[keys[index]]) yield* walk(index + 1, { ...picked, [keys[index]]: value });
  };
  yield* walk(0, {});
}

const ATTACK_CARDS = CARD_IDS.filter((id) => {
  const first = getCardDef(id).fx?.[0];
  return first?.op === 'attack' && first.to !== 'random';
});

test('card faces: the attack number shown is the first hit dealt', () => {
  let checked = 0;
  for (const id of ATTACK_CARDS) {
    for (const up of [false, true]) {
      for (const at of grid({ tide: ['high', 'low'], enemy: ['brineLeech', 'wreckCrab', 'kelpStrangler'], soaked: [0, 2], rusted: [0, 1], kindle: [0, 3] })) {
        const { state, uids } = setupCombat({
          hand: [[id, up]], exhaust: ['spark', 'spark', 'spark'], enemies: [at.enemy], enemyHp: [300], tide: at.tide, energy: 3,
          player: { statuses: { rusted: at.rusted, kindle: at.kindle } },
        });
        const target = state.enemies[0];
        target.statuses.soaked = at.soaked;
        target.statuses.brine = 2;
        const shown = previewCardNumbers(state, uids.hand[0], target.uid).shown.n0;
        const { events } = act(state, { type: 'play', uid: uids.hand[0], target: getCardDef(id).target === 'enemy' ? target.uid : undefined });
        const firstHit = events.find((event) => event.type === 'hit');
        assert.equal(firstHit.amount, shown, `${id}${up ? '+' : ''} at ${JSON.stringify(at)}`);
        checked += 1;
      }
    }
  }
  assert.ok(checked > 1000);
});

const ATTACK_MOVES = ENEMY_IDS.flatMap((id) => {
  const def = getEnemyDef(id);
  const listed = (moves, phase) => Object.entries(moves).filter(([, move]) => move.dmg).map(([move]) => ({ id, move, phase }));
  return [...listed(def.moves, 1), ...listed(def.phase2?.moves ?? {}, 2)];
});

test('intent flags: the damage and HP loss shown are what the move deals', () => {
  let checked = 0;
  for (const { id, move, phase } of ATTACK_MOVES) {
    for (const at of grid({ tide: ['high', 'low'], kindle: [0, 2], rusted: [0, 1], soaked: [0, 2], guard: [0, 7, 40] })) {
      const { state } = setupCombat({ enemies: [id], tide: at.tide, player: { guard: at.guard, statuses: { soaked: at.soaked } } });
      const enemy = state.enemies[0];
      if (phase === 2) {
        enemy.phase = 2;
        enemy.traits = [...getEnemyDef(id).phase2.traits];
      }
      enemy.statuses.kindle = at.kindle;
      enemy.statuses.rusted = at.rusted;
      setIntent(enemy, move);
      const preview = previewIntent(state, enemy);
      const hpBefore = state.player.hp;
      state.phase = 'enemy';
      const events = resolveEffects(state, intentEffects(enemy));
      const hits = events.filter((event) => event.type === 'hit' && event.target === 'player');
      const where = `${id} ${move} at ${JSON.stringify(at)}`;
      assert.equal(hits.length, preview.hits, where);
      for (const hit of hits) assert.equal(hit.amount, preview.damage, where);
      assert.equal(hpBefore - state.player.hp, preview.hpLoss, where);
      checked += 1;
    }
  }
  assert.ok(checked > 1000);
});

test('a charging intent shows the hit it winds up, at the tide it will land in', () => {
  for (const [id, wind, phase] of [['bellDiver', 'wind', 1], ['harpoonWight', 'aim', 1], ['undertow', 'gather', 2]]) {
    for (const tide of ['high', 'low']) {
      const { state } = setupCombat({ enemies: [id], enemyHp: [400], tide, hand: [] });
      const enemy = state.enemies[0];
      if (phase === 2) {
        enemy.phase = 2;
        enemy.traits = [...getEnemyDef(id).phase2.traits];
        enemy.patternIndex = getEnemyDef(id).phase2.pattern.indexOf(wind) + 1;
      } else {
        enemy.patternIndex = getEnemyDef(id).pattern.indexOf(wind) + 1;
      }
      setIntent(enemy, wind);
      const promised = previewIntent(state, enemy).next;
      const { state: next } = act(state, { type: 'endTurn' });
      const landing = previewIntent(next, next.enemies[0]);
      assert.equal(landing.move, promised.move, `${id} at ${tide}`);
      assert.equal(landing.damage, promised.damage, `${id} at ${tide}: wind-up promised ${promised.damage}`);
    }
  }
});

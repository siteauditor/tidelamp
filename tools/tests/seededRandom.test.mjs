// Seeded randomness: reproducible per seed, independent per stream, plain JSON state.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStreams, nextFloat, randomInt, seedFromText, seedLabel, shuffleInPlace, weightedPick, STREAMS } from '../../game/src/core/seededRandom.js';

test('the same seed gives the same sequence on every stream', () => {
  const a = createStreams('tide-42');
  const b = createStreams('tide-42');
  for (let index = 0; index < 50; index += 1) {
    for (const stream of STREAMS) assert.equal(nextFloat(a, stream), nextFloat(b, stream));
  }
  assert.deepEqual(a, b);
});

test('streams are independent: drawing from one never moves another', () => {
  const a = createStreams('x');
  const b = createStreams('x');
  for (let index = 0; index < 20; index += 1) nextFloat(a, 'shuffle');
  assert.equal(nextFloat(a, 'map'), nextFloat(b, 'map'));
});

test('values stay in range and the state survives a JSON round trip', () => {
  const rng = createStreams(7);
  for (let index = 0; index < 1000; index += 1) {
    const value = nextFloat(rng, 'combat');
    assert.ok(value >= 0 && value < 1);
    assert.ok(randomInt(rng, 'combat', 6) < 6);
  }
  const copy = JSON.parse(JSON.stringify(rng));
  assert.equal(nextFloat(copy, 'enemy'), nextFloat(rng, 'enemy'));
});

test('shuffle is a permutation and weightedPick never picks a zero weight', () => {
  const rng = createStreams('perm');
  const list = Array.from({ length: 30 }, (_, index) => index);
  const shuffled = shuffleInPlace(rng, 'shuffle', [...list]);
  assert.deepEqual([...shuffled].sort((x, y) => x - y), list);
  assert.notDeepEqual(shuffled, list);
  for (let index = 0; index < 200; index += 1) {
    const pick = weightedPick(rng, 'enemy', [{ id: 'a', weight: 0 }, { id: 'b', weight: 3 }, { id: 'c', weight: 1 }]);
    assert.notEqual(pick.id, 'a');
  }
  assert.equal(weightedPick(rng, 'enemy', [{ id: 'a', weight: 0 }]), null);
});

test('seeds from text are stable and labels are short and printable', () => {
  assert.equal(seedFromText('abc'), seedFromText('abc'));
  assert.notEqual(seedFromText('abc'), seedFromText('abd'));
  assert.match(seedLabel(123456789), /^[A-Z0-9]{6}$/);
});

test('unknown streams are refused', () => {
  assert.throws(() => nextFloat(createStreams(1), 'nope'));
});

// Replay determinism, save round-trips at every room, and the save rules of section 8: saves happen at room
// entry only, loading mid-room restarts the room from its entry state with the same seed, and a corrupt or
// old save is discarded quietly.

import test from 'node:test';
import assert from 'node:assert/strict';
import { botRunAction, makeBot, playRun } from '../runBots.mjs';
import { createRun, dispatchRun } from '../../game/src/run/runState.js';
import { isCheckpoint, isValidSave, loadRun, parseSave, saveRun, SAVE_VERSION } from '../../game/src/core/saveRun.js';

/** FNV-1a over the state's JSON: equal states give equal hashes. */
export function stateHash(value) {
  const text = JSON.stringify(value);
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/** Play a bot run, recording every action and every checkpoint run. */
function recordRun(seed, botName) {
  const actions = [];
  const checkpoints = [];
  const { run } = playRun(seed, botName, {
    onStep(next, action, result) {
      actions.push(action);
      if (isCheckpoint(result.events)) checkpoints.push({ run: next, at: actions.length });
    },
  });
  return { run, actions, checkpoints };
}

function replay(seed, actions) {
  let run = createRun(seed);
  for (const action of actions) run = dispatchRun(run, action).run;
  return run;
}

const SEEDS = ['replay-1', 'replay-2', 'replay-3', 'replay-4', 'replay-5', 'replay-6'];

test('replay determinism: the same seed and action list give the same final state hash, twice', () => {
  for (const [index, seed] of SEEDS.entries()) {
    const bot = ['generalist', 'surge', 'salvage', 'brine', 'lamp', 'random'][index];
    const { run, actions } = recordRun(seed, bot);
    assert.ok(actions.length > 20, `${seed} took only ${actions.length} actions`);
    const first = stateHash(replay(seed, actions));
    const second = stateHash(replay(seed, actions));
    assert.equal(first, second);
    assert.equal(first, stateHash(run));
  }
});

test('different seeds give different runs', () => {
  const hashes = new Set(['a', 'b', 'c', 'd'].map((seed) => stateHash(playRun(`seed-${seed}`, 'generalist').run)));
  assert.equal(hashes.size, 4);
});

test('save round-trip at every room: serialize, parse, hash equal, and play goes on identically', () => {
  let rooms = 0;
  for (const seed of SEEDS) {
    const { checkpoints, actions } = recordRun(seed, 'generalist');
    for (const { run, at } of checkpoints) {
      const text = JSON.stringify(run);
      const loaded = parseSave(text);
      if (run.phase === 'victory' || run.phase === 'defeat') {
        assert.equal(loaded, null, 'a finished run is not continued');
        continue;
      }
      assert.ok(isValidSave(run), `checkpoint in ${run.phase} is not a valid save`);
      assert.equal(stateHash(loaded), stateHash(run));
      if (at < actions.length) {
        assert.equal(stateHash(dispatchRun(loaded, actions[at]).run), stateHash(dispatchRun(run, actions[at]).run));
      }
      rooms += 1;
    }
  }
  assert.ok(rooms > 40, `only ${rooms} rooms saved`);
});

test('saving happens at room entry only, never mid-combat', () => {
  const bot = makeBot('generalist', 'entry-only');
  let run = createRun('entry-only');
  let saves = 0;
  for (let action = botRunAction(run, bot), step = 0; action && step < 400; action = botRunAction(run, bot), step += 1) {
    const result = dispatchRun(run, action);
    if (action.type === 'combat') assert.equal(isCheckpoint(result.events), result.events.some((event) => ['runLost', 'actEnd'].includes(event.type)));
    if (isCheckpoint(result.events)) saves += 1;
    run = result.run;
  }
  assert.ok(saves > 3);
});

test('loading mid-combat restarts the room from its entry state with the same seed', () => {
  const bot = makeBot('generalist', 'restart');
  let run = createRun('restart');
  let entry = null;
  const sinceEntry = [];
  for (let action = botRunAction(run, bot); action; action = botRunAction(run, bot)) {
    const result = dispatchRun(run, action);
    run = result.run;
    if (isCheckpoint(result.events)) {
      entry = JSON.stringify(run);
      sinceEntry.length = 0;
    } else {
      sinceEntry.push(action);
    }
    if (run.phase === 'combat' && run.combat.turn >= 3) break;
  }
  const loaded = parseSave(entry);
  assert.equal(loaded.phase, 'combat');
  assert.equal(loaded.combat.turn, 1, 'the save holds the room as it was entered');
  let again = loaded;
  for (const action of sinceEntry) again = dispatchRun(again, action).run;
  assert.equal(stateHash(again), stateHash(run), 'the same actions from the entry state reach the same combat');
});

test('a corrupt, old-version or wrong-shape save is discarded quietly', () => {
  const store = new Map();
  globalThis.window = {
    localStorage: {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, String(value)),
      removeItem: (key) => store.delete(key),
    },
  };
  try {
    const good = createRun('save-shapes');
    saveRun(good);
    assert.equal(stateHash(loadRun()), stateHash(good));

    const key = [...store.keys()][0];
    for (const bad of ['{not json', JSON.stringify({ ...good, version: SAVE_VERSION - 1 }), JSON.stringify({ ...good, deck: [] }),
      JSON.stringify({ ...good, phase: 'nowhere' }), JSON.stringify({ ...good, hp: Number.NaN }), 'null', '42']) {
      store.set(key, bad);
      assert.equal(loadRun(), null);
      assert.equal(store.has(key), false, 'the bad save is removed');
    }
    store.set('tidelamp.run.v1', JSON.stringify({ version: 1 }));
    assert.equal(loadRun(), null);
    assert.equal(store.has('tidelamp.run.v1'), false, 'old-version keys are cleared');

    saveRun({ ...good, phase: 'defeat' });
    assert.equal(store.has(key), false, 'a finished run clears the save');
  } finally {
    delete globalThis.window;
  }
});

test('with no storage at all, saving and loading do nothing and never throw', () => {
  globalThis.window = { get localStorage() { throw new Error('denied'); } };
  try {
    assert.doesNotThrow(() => saveRun(createRun('no-storage')));
    assert.equal(loadRun(), null);
  } finally {
    delete globalThis.window;
  }
});

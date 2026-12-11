// Fuzz: 5,000 seeded runs of the random bot (random routes, random legal plays, random picks), every
// invariant in runInvariants.mjs checked after every action. The random bot rarely leaves act 1, so the
// heuristic bots also play 60 runs each under the same checks to reach the later acts, markets and events.
// FUZZ_RUNS overrides the count for a quick local pass.

import test from 'node:test';
import assert from 'node:assert/strict';
import { BOT_NAMES, playRun } from '../runBots.mjs';
import { assertRunInvariants } from './runInvariants.mjs';

const RANDOM_RUNS = Number(process.env.FUZZ_RUNS ?? 5000);
const HEURISTIC_RUNS = Math.max(1, Math.round(RANDOM_RUNS / 80));

function fuzz(botName, count) {
  const reached = { acts: new Set(), phases: new Set() };
  let actions = 0;
  for (let index = 1; index <= count; index += 1) {
    const seed = `fuzz-${botName}-${index}`;
    try {
      const { steps } = playRun(seed, botName, {
        onStep(run, action, result) {
          reached.acts.add(run.act);
          reached.phases.add(run.phase);
          assertRunInvariants(run, result);
        },
      });
      actions += steps;
    } catch (error) {
      error.message = `seed ${seed}: ${error.message}`;
      throw error;
    }
  }
  return { reached, actions };
}

test(`fuzz: ${RANDOM_RUNS} random-bot runs keep every invariant after every action`, () => {
  const { reached, actions } = fuzz('random', RANDOM_RUNS);
  assert.ok(actions > RANDOM_RUNS * 10, `only ${actions} actions taken`);
  assert.ok(reached.phases.has('combat') && reached.phases.has('defeat'));
});

test(`fuzz: the heuristic bots keep every invariant through all three acts (${HEURISTIC_RUNS} runs each)`, () => {
  const acts = new Set();
  const phases = new Set();
  for (const botName of BOT_NAMES.filter((name) => name !== 'random')) {
    const { reached } = fuzz(botName, HEURISTIC_RUNS);
    for (const act of reached.acts) acts.add(act);
    for (const phase of reached.phases) phases.add(phase);
  }
  if (RANDOM_RUNS >= 1000) {
    assert.deepEqual([...acts].sort(), [1, 2, 3]);
    for (const phase of ['chart', 'combat', 'reward', 'rest', 'shop', 'event', 'actEnd']) assert.ok(phases.has(phase), `no run reached ${phase}`);
  }
});

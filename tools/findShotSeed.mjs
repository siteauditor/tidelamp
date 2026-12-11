// Search seeds for screenshot runs: plays each seed with the autopilot (as the game would with the same
// keys) and reports where a cover moment comes up and how far the run gets.
// Usage: node tools/findShotSeed.mjs [count] [--bot]   (--bot drives every screen as the generalist bot, to reach act 3)

import { createRun, dispatchRun } from '../game/src/run/runState.js';
import { botDriver, decide, isCoverMoment, isFinalBossMoment } from './shotAutopilot.mjs';

/** Play one seed; returns the floor of the first cover moment (or null) and where the run ended. */
export function probeSeed(seed, useBot = false) {
  // The same chart the game deals for `?seed=N&play`, so what the probe finds is what the capture sees.
  let run = createRun(String(seed));
  const next = useBot ? botDriver(seed) : decide;
  let cover = null;
  let boss = null;
  let finalBoss = null;
  for (let step = 0; step < 8000; step += 1) {
    if (cover === null && run.phase === 'combat' && isCoverMoment(run)) cover = run.floor;
    if (boss === null && run.phase === 'combat' && run.room?.type === 'boss' && run.combat.turn >= 2
      && run.combat.phase === 'player' && run.combat.energy === run.combat.maxEnergy) boss = run.combat.turn;
    if (finalBoss === null && isFinalBossMoment(run)) finalBoss = step;
    const action = next(run);
    if (!action) break;
    run = dispatchRun(run, action).run;
  }
  return { seed, cover, boss, finalBoss, end: run.phase, act: run.act, floor: run.floor };
}

const count = Number(process.argv[2] ?? 200);
const useBot = process.argv.includes('--bot');
const hits = [];
for (let seed = 1; seed <= count; seed += 1) {
  const result = probeSeed(seed, useBot);
  if (result.cover !== null || result.finalBoss !== null) hits.push(result);
}
console.log(hits.slice(0, 30).map((hit) => `seed ${hit.seed}: cover on floor ${hit.cover}, boss turn ${hit.boss}, act 3 boss at step ${hit.finalBoss}, ended ${hit.end} in act ${hit.act} on floor ${hit.floor}`).join('\n'));
console.log(`${hits.filter((hit) => hit.cover !== null).length} of ${count} seeds have a cover moment, ${hits.filter((hit) => hit.finalBoss !== null).length} reach the act 3 boss moment`);

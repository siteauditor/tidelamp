// Search seeds for screenshot runs: plays each seed with the autopilot (as the game would with the same
// keys) and reports where a cover moment comes up and how far the run gets. Usage: node tools/findShotSeed.mjs [count]

import { createRun, dispatchRun } from '../game/src/run/runState.js';
import { decide, isCoverMoment } from './shotAutopilot.mjs';

/** Play one seed; returns the floor of the first cover moment (or null) and where the run ended. */
export function probeSeed(seed) {
  // The same chart the game deals for `?seed=N&play`, so what the probe finds is what the capture sees.
  let run = createRun(String(seed));
  let cover = null;
  let boss = null;
  for (let step = 0; step < 4000; step += 1) {
    if (cover === null && run.phase === 'combat' && isCoverMoment(run)) cover = run.floor;
    if (boss === null && run.phase === 'combat' && run.room?.type === 'boss' && run.combat.turn >= 2
      && run.combat.phase === 'player' && run.combat.energy === run.combat.maxEnergy) boss = run.combat.turn;
    const action = decide(run);
    if (!action) break;
    run = dispatchRun(run, action).run;
  }
  return { seed, cover, boss, end: run.phase, floor: run.floor };
}

const count = Number(process.argv[2] ?? 200);
const hits = [];
for (let seed = 1; seed <= count; seed += 1) {
  const result = probeSeed(seed);
  if (result.cover !== null) hits.push(result);
}
console.log(hits.slice(0, 20).map((hit) => `seed ${hit.seed}: cover on floor ${hit.cover}, boss turn ${hit.boss}, ended ${hit.end} on floor ${hit.floor}`).join('\n'));
console.log(`${hits.length} of ${count} seeds have a cover moment`);

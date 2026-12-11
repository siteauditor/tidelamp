// The judge shots, each played through real key presses from a fixed seed: the autopilot decides, the page
// receives the keys. The cover is turn 2 of a three-enemy fight: an attack has just landed (its number still
// in the air) and a second attack is raised with its targeting line drawn. The last shot plays a whole run,
// three acts of every screen, as the simulator's generalist bot would, to the act 3 boss.

import { botDriver, decide, isCoverMoment, isFinalBossMoment, keysFor } from './shotAutopilot.mjs';
import { getCardDef } from '../game/src/data/cardLibrary.js';
import { livingEnemies } from '../game/src/combat/combatState.js';
import { legalActions } from '../game/src/combat/turnFlow.js';

/** Seeds found by tools/findShotSeed.mjs (the final one with --bot). */
const COVER_SEED = 305;
const FINAL_SEED = 33;
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const KEY_CODES = { Enter: 13, ArrowRight: 39, ArrowLeft: 37, Escape: 27, Tab: 9, ' ': 32 };

/** True when the page shows the screen for the run's phase and nothing is playing back. */
export const SETTLED = `(() => { const a = window.tidelamp; if (!a || !a.run) return false; if (a.view && a.view.playback) return false;
  const want = { chart: 'chart', combat: 'combat', reward: 'spoils', rest: 'rest', shop: 'market', event: 'event', actEnd: 'act', victory: 'summary', defeat: 'summary' }[a.run.phase];
  return a.view && a.view.kind === want; })()`;

/** Press one key as a real key event (keyDown and keyUp with its code). */
export async function press(driver, key) {
  const code = KEY_CODES[key] ?? key.toUpperCase().charCodeAt(0);
  const name = key.length === 1 && /[a-z]/i.test(key) ? `Key${key.toUpperCase()}` : /^[0-9]$/.test(key) ? `Digit${key}` : key;
  await driver.key(key, name, code);
  await pause(40);
}

async function readRun(driver) {
  await driver.waitUntil(SETTLED, 20000);
  return driver.evaluate('JSON.parse(JSON.stringify(window.tidelamp.run))');
}

/** Drive the run with `next` (the plain autopilot by default) until `stop(run)` holds; returns that run. */
async function autopilot(driver, stop, next = decide, limit = 600) {
  for (let step = 0; step < limit; step += 1) {
    const run = await readRun(driver);
    // The boss intro takes the first key, as it does for a player: row in with Enter.
    if (await driver.evaluate('document.querySelector(".boss-intro") !== null')) {
      await press(driver, 'Enter');
      continue;
    }
    // First-combat tips: put each away with G, as a keeper who has read it would.
    if (await driver.evaluate('document.querySelector(".tip-slip.is-shown") !== null')) {
      await press(driver, 'g');
      continue;
    }
    if (stop(run)) return run;
    const action = next(run);
    if (!action) throw new Error(`autopilot: run ended (${run.phase}) before the moment`);
    for (const key of keysFor(run, action)) await press(driver, key);
  }
  throw new Error('autopilot: moment not reached');
}

/** Scenes in file order: the first is the cover. */
export const scenes = [
  {
    file: '1-combat.jpg',
    url: `/?seed=${COVER_SEED}&play`,
    async play(driver) {
      await press(driver, 'f');
      let run = await autopilot(driver, (current) => current.phase === 'combat' && isCoverMoment(current));
      await press(driver, 'f');
      await pause(200);
      const attacks = () => run.combat.zones.hand.filter((uid) => getCardDef(run.combat.cards[uid].id, run.combat.cards[uid].up).type === 'attack');
      const first = attacks().find((uid) => uid !== run.combat.moored) ?? attacks()[0];
      const enemies = livingEnemies(run.combat);
      const target = enemies.find((enemy) => enemy.guard === 0 && enemy.hp >= 14);
      const aim = enemies.indexOf(target);
      await press(driver, String(run.combat.zones.hand.indexOf(first) + 1));
      for (let step = 0; step < aim; step += 1) await press(driver, 'ArrowRight');
      await press(driver, 'Enter');
      await pause(330);
      run = await driver.evaluate('JSON.parse(JSON.stringify(window.tidelamp.run))');
      const second = attacks()[0];
      if (second) {
        await press(driver, String(run.combat.zones.hand.indexOf(second) + 1));
        const living = livingEnemies(run.combat);
        const next = (living.findIndex((enemy) => enemy.uid === target.uid) + 1) % living.length;
        for (let step = 0; step < next; step += 1) await press(driver, 'ArrowRight');
      }
      const box = await driver.centreOf(`.enemy[data-uid="${target.uid}"] .figure`);
      await driver.move(box.x - 60, box.y + 260, 1);
      await pause(90);
    },
  },
  {
    file: '2-chart.jpg',
    url: `/?seed=${COVER_SEED}&play`,
    async play(driver) {
      await press(driver, 'f');
      await autopilot(driver, (run) => run.phase === 'chart' && run.floor === 2);
      await press(driver, 'f');
      await press(driver, 'ArrowRight');
      await pause(500);
    },
  },
  {
    file: '3-reward.jpg',
    url: `/?seed=${COVER_SEED}&play`,
    async play(driver) {
      await press(driver, 'f');
      await autopilot(driver, (run) => run.phase === 'reward' && run.floor === 2 && run.spoils.cards.length === 3);
      await press(driver, 'f');
      const box = await driver.centreOf('.choice[data-index="1"]');
      await driver.move(box.x, box.y, 4);
      await pause(500);
    },
  },
];

scenes.push({
  file: '4-boss.jpg',
  url: `/?seed=${FINAL_SEED}&play`,
  async play(driver) {
    // A whole run through three acts, every screen by key, to the Undertow with powers and statuses in play.
    await press(driver, 'f');
    const run = await autopilot(driver, isFinalBossMoment, botDriver(FINAL_SEED), 3000);
    await press(driver, 'f');
    await pause(200);
    // Raise the most telling card aimed at the boss: a drafted card over a basic one, an attack over a skill.
    const hand = run.combat.zones.hand;
    const rank = (uid) => {
      const def = getCardDef(run.combat.cards[uid].id, run.combat.cards[uid].up);
      return (def.rarity === 'basic' ? 0 : 2) + (def.type === 'attack' ? 1 : 0);
    };
    const aimed = legalActions(run.combat).filter((action) => action.type === 'play' && action.target).map((action) => action.uid);
    const card = [...new Set(aimed)].sort((a, b) => rank(b) - rank(a))[0];
    if (card) await press(driver, String(hand.indexOf(card) + 1));
    await pause(400);
  },
});

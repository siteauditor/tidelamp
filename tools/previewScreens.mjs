// Look at any screen of a real run: a bot plays the run in Node until it reaches the wanted moment, the run is
// written into the page's save, the page continues it in headless Chrome, and the screen is captured with any
// console errors listed. For reviewing screens against the design checklist. Usage:
//   node tools/previewScreens.mjs shop event actEnd boss:motherOfHulls combat:3 reward chart
// Captures land in tools/.captures/preview-<name>.png.

import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { botRunAction, makeBot } from './runBots.mjs';
import { createRun, dispatchRun } from '../game/src/run/runState.js';
import { KEEPSAKE_IDS } from '../game/src/data/keepsakes.js';
import { connect, pause, startChrome, startServer } from './captureScreenshots.mjs';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));

/** Whether a run is at the moment a preview name asks for (phase, phase:act, boss:id, combat:act). */
export function atMoment(run, name) {
  const [kind, arg] = name.split(':');
  if (kind === 'boss') return run.phase === 'combat' && run.combat.enemies.some((enemy) => enemy.id === arg) && run.combat.turn >= 2;
  if (kind === 'bossIntro') return run.phase === 'combat' && run.room?.type === 'boss' && run.act === Number(arg ?? 1);
  if (kind === 'combat') return run.phase === 'combat' && run.act === Number(arg ?? 1) && run.combat.turn >= 2;
  if (kind === 'pick') return Boolean(run.pick);
  return run.phase === kind && (!arg || run.act === Number(arg));
}

/** Play bot runs from successive seeds until one reaches the moment; returns that run's JSON, or null. */
export function findMoment(name, seeds = 300) {
  for (let seed = 1; seed <= seeds; seed += 1) {
    const bot = makeBot('generalist', `preview${seed}`);
    let run = createRun(`preview${seed}`);
    for (let action = botRunAction(run, bot), steps = 0; action && steps < 5000; action = botRunAction(run, bot), steps += 1) {
      run = dispatchRun(run, action).run;
      if (atMoment(run, name)) return run;
    }
  }
  return null;
}

async function main() {
  const names = process.argv.slice(2);
  const serverPort = 8500 + Math.floor(Math.random() * 400);
  const debugPort = 9700 + Math.floor(Math.random() * 200);
  const profile = await mkdtemp(join(tmpdir(), 'tidelamp-preview-'));
  const server = await startServer(serverPort);
  const { child: chrome, socketUrl } = await startChrome(debugPort, profile);
  const base = `http://127.0.0.1:${serverPort}/`;
  try {
    const driver = await connect(socketUrl);
    await driver.send('Runtime.enable');
    const errors = [];
    driver.listeners.push((data) => {
      if (data.method === 'Runtime.exceptionThrown') errors.push(data.params.exceptionDetails.exception?.description ?? data.params.exceptionDetails.text);
      if (data.method === 'Runtime.consoleAPICalled' && data.params.type === 'error') errors.push(data.params.args.map((arg) => arg.value ?? arg.description).join(' '));
    });
    await driver.open(base);
    for (const name of names) {
      const [moment, modifier] = name.split('+');
      const run = findMoment(moment);
      if (!run) { console.log(`${name}: no bot run reached it`); continue; }
      if (modifier === 'crowded') {
        // Worst case for the top bar: pockets full of keepsakes.
        run.keepsakes = [...new Set([...run.keepsakes, ...KEEPSAKE_IDS])].slice(0, 14);
        if (run.combat) run.combat.keepsakes = [...run.keepsakes];
      }
      if (modifier === 'fat') {
        // A late-run deck of 36 cards, to check the pick grid still shows every card.
        const extra = ['tidepool', 'driftnet', 'whitecap', 'ballast', 'corrode', 'saltSpray'];
        while (run.deck.length < 36) run.deck.push({ id: extra[run.deck.length % extra.length], up: false });
      }
      // Tips count as read, except with `+tips` (the first one shows) or `+tips2` (the second).
      const seen = { tips: '[]', tips2: '["energy"]' }[modifier] ?? '["energy","intents","tide","moor"]';
      await driver.evaluate(`localStorage.setItem('tidelamp.run.v2', ${JSON.stringify(JSON.stringify(run))}); localStorage.setItem('tidelamp.tips.v1', '${seen}'); true`);
      await driver.open(base);
      await driver.waitUntil('document.fonts.status === "loaded" && document.querySelector("#stage").children.length > 0');
      await driver.key('c', 'KeyC', 67);
      await pause(900);
      const out = join(ROOT, 'tools', '.captures', `preview-${name.replace(/[:+]/g, '-')}.png`);
      await driver.shoot(out);
      console.log(`${name}: ${out}${errors.length ? `\n  errors: ${errors.splice(0).join('\n  ')}` : ''}`);
    }
  } finally {
    chrome.kill();
    server.kill();
    await pause(300);
    await rm(profile, { recursive: true, force: true }).catch(() => {});
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}

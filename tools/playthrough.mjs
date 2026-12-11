// A whole run in Chrome with one kind of input: keys only or mouse only, from the title screen to the run
// summary. The simulator's generalist bot decides; every decision is carried out as key presses or as clicks
// on the elements a player would click (cards, enemies, islands, wares, choices). First-combat tips, the boss
// intro and confirmations are answered with the same input. Reports every console error and exception.
// Usage: node tools/playthrough.mjs [--input keys|mouse] [--seed 10] [--width 1280 --height 800]

import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect, pause, startChrome, startServer } from './captureScreenshots.mjs';
import { SETTLED, press } from './shotScenes.mjs';
import { botDriver, keysFor, pickPosition } from './shotAutopilot.mjs';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));

/** Play one run; returns { input, seed, steps, end, act, floor, errors }. */
export async function playThrough(driver, base, { input = 'keys', seed = '10' } = {}) {
  const errors = [];
  driver.listeners.push((data) => {
    if (data.method === 'Runtime.exceptionThrown') errors.push(data.params.exceptionDetails.exception?.description ?? data.params.exceptionDetails.text);
    if (data.method === 'Runtime.consoleAPICalled' && data.params.type === 'error') errors.push(data.params.args.map((arg) => arg.value ?? arg.description).join(' '));
  });
  await driver.open(`${base}?seed=${seed}`);
  await driver.waitUntil('document.fonts.status === "loaded" && document.querySelector(".title-screen") !== null');
  if (input === 'keys') await press(driver, 'n');
  else await clickOn(driver, '[data-go="new"]');

  const next = botDriver(seed);
  let steps = 0;
  for (; steps < 4000; steps += 1) {
    await driver.waitUntil(SETTLED, 30000);
    if (await answerOverlay(driver, input)) continue;
    const run = await driver.evaluate('JSON.parse(JSON.stringify(window.tidelamp.run))');
    if (run.phase === 'victory' || run.phase === 'defeat') return { input, seed, steps, end: run.phase, act: run.act, floor: run.floor, errors };
    const action = next(run);
    if (!action) throw new Error(`no action in phase ${run.phase}`);
    if (input === 'keys') for (const key of keysFor(run, action)) await press(driver, key);
    else await clickFor(driver, run, action);
  }
  throw new Error('playthrough: run did not end');
}

/** Answer whatever stands over the table (boss intro, a tip, a confirmation); true when something was answered. */
async function answerOverlay(driver, input) {
  const open = await driver.evaluate(`(() => {
    if (document.querySelector('.boss-intro')) return 'intro';
    if (document.querySelector('.veil [data-do="yes"]')) return 'confirm';
    if (document.querySelector('.tip-slip.is-shown')) return 'tip';
    return null; })()`);
  if (!open) return false;
  if (input === 'keys') await press(driver, { intro: 'Enter', confirm: 'y', tip: 'g' }[open]);
  else await clickOn(driver, { intro: '.boss-intro', confirm: '.veil [data-do="yes"]', tip: '.tip-slip [data-tip-done]' }[open]);
  await pause(120);
  return true;
}

/** Carry out a run action with the mouse. */
async function clickFor(driver, run, action) {
  const inner = action.action;
  switch (action.type) {
    case 'travel': return clickOn(driver, `.chart-screen [data-node="${action.node}"]`);
    case 'combat':
      if (inner.type === 'endTurn') return clickOn(driver, '.end-turn');
      await clickOn(driver, `.hand .card[data-uid="${inner.uid}"]`);
      await pause(120);
      if (inner.type === 'moor') return clickOn(driver, '.moor-button');
      if (inner.target) return clickOn(driver, `.enemy[data-uid="${inner.target}"] .figure`);
      return clickOn(driver, `.hand .card[data-uid="${inner.uid}"]`);
    case 'takeCard': return clickOn(driver, `.choice[data-index="${action.index}"]`);
    case 'takeKeepsake': return clickOn(driver, `[data-do="keepsake"][data-index="${action.index ?? 0}"]`);
    case 'takePearls': return clickOn(driver, '[data-do="pearls"]');
    case 'skipCards': return clickOn(driver, '[data-do="skip"]');
    case 'leave': return clickOn(driver, '[data-do="leave"]');
    case 'restHeal': return clickOn(driver, '[data-do="heal"]');
    case 'restUpgrade':
      await clickOn(driver, '[data-do="upgrade"]');
      await pause(300);
      return clickOn(driver, `.deck-viewer .cell[data-position="${pickPosition(run, 'upgrade', action.index)}"]`);
    case 'pickCard': return clickOn(driver, `.deck-viewer .cell[data-position="${pickPosition(run, run.pick.kind, action.index)}"]`);
    case 'buyCard': return clickOn(driver, `[data-buy="card"][data-index="${action.index}"]`);
    case 'buyKeepsake': return clickOn(driver, `[data-buy="keepsake"][data-index="${action.index}"]`);
    case 'buyRemoval': return clickOn(driver, '[data-buy="removal"]');
    case 'eventChoice': return clickOn(driver, `[data-choice="${action.index}"]`);
    case 'nextAct': return clickOn(driver, '[data-do="next"]');
    case 'abandon':
      await clickOn(driver, '[data-action="pause"]');
      await clickOn(driver, '[data-do="abandon"]');
      return clickOn(driver, '[data-do="yes"]');
    default: throw new Error(`no clicks for ${action.type}`);
  }
}

/**
 * Click an element where a player could: a point inside it that is not covered by anything else (hand cards
 * overlap, and hovering one moves its neighbours, so the point is found again after the pointer arrives).
 */
async function clickOn(driver, selector) {
  const find = `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null;
    const r = el.getBoundingClientRect();
    for (const fy of [0.2, 0.4, 0.6, 0.1, 0.8]) for (const fx of [0.3, 0.15, 0.5, 0.7, 0.85]) {
      const x = r.left + r.width * fx; const y = r.top + r.height * fy;
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
      const hit = document.elementFromPoint(x, y); if (hit && (hit === el || el.contains(hit))) return { x, y }; }
    return null; })()`;
  let point = null;
  for (let attempt = 0; attempt < 20 && !point; attempt += 1) {
    point = await driver.evaluate(find);
    if (!point) await pause(100);
  }
  if (!point) throw new Error(`nothing clickable at ${selector}`);
  await driver.move(point.x, point.y, 3);
  await pause(140);
  const settled = await driver.evaluate(find);
  if (!settled) throw new Error(`${selector} moved out from under the pointer`);
  await driver.click(settled.x, settled.y);
  await pause(60);
}

async function main() {
  const args = process.argv.slice(2);
  const option = (name, fallback) => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : fallback; };
  const input = option('--input', 'keys');
  const seed = option('--seed', '10');
  const serverPort = 8100 + Math.floor(Math.random() * 300);
  const debugPort = 9300 + Math.floor(Math.random() * 300);
  const profile = await mkdtemp(join(tmpdir(), 'tidelamp-playthrough-'));
  const server = await startServer(serverPort);
  const { child: chrome, socketUrl } = await startChrome(debugPort, profile);
  try {
    const driver = await connect(socketUrl);
    const width = Number(option('--width', 1280));
    const height = Number(option('--height', 800));
    await driver.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    const started = Date.now();
    const result = await playThrough(driver, `http://127.0.0.1:${serverPort}/`, { input, seed });
    const out = join(ROOT, 'tools', '.captures', `playthrough-${input}-${seed}.png`);
    await driver.shoot(out);
    console.log(`${input} seed ${seed}: ${result.end} in act ${result.act}, floor ${result.floor}, ${result.steps} actions, ${Math.round((Date.now() - started) / 1000)} s, ${result.errors.length} console errors`);
    for (const error of result.errors) console.log(`  error: ${error}`);
    console.log(`  summary: ${out}`);
    if (result.errors.length) process.exitCode = 1;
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

// Balance simulator: every bot plays seeded runs, then the report shows win rates against the targets, where
// runs end, how long fights last, and a table per card and keepsake (pick rate, win rate when owned, times
// played or triggered) with flags for anything never used or far out of band. Plain JavaScript in a .ts file,
// so Node runs it directly. Usage:
//   node tools/simulateRuns.ts                    200 runs per bot, report to stdout
//   node tools/simulateRuns.ts --runs 50 --bots generalist,random
//   node tools/simulateRuns.ts --md tools/reports/balance.md   also write the report as markdown
//   node tools/simulateRuns.ts --strict           exit 1 when a target is missed

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { BOT_NAMES, playRun } from './runBots.mjs';
import { CARD_IDS, getCardDef, draftableCards } from '../game/src/data/cardLibrary.js';
import { KEEPSAKE_IDS, getKeepsakeDef } from '../game/src/data/keepsakes.js';

const TARGETS = {
  generalist: [0.30, 0.50],
  archetype: [0.20, 0.55],
  random: [0, 0.03],
  act1Fight: [3, 5],
  boss: [7, 12],
};
const ARCHETYPE_BOTS = ['surge', 'salvage', 'brine', 'lamp'];

function option(name, fallback) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : fallback;
}

/** Fresh per-item counters. */
function tally(ids) {
  return Object.fromEntries(ids.map((id) => [id, { offered: 0, picked: 0, owned: 0, ownedWins: 0, used: 0 }]));
}

/** Play `count` runs with one bot, folding every action into the shared card and keepsake tallies. */
export function simulateBot(botName, count, cards, keepsakes) {
  const result = { bot: botName, runs: count, wins: 0, deaths: {}, fights: [], steps: 0, acts: { 1: 0, 2: 0, 3: 0 } };
  for (let index = 1; index <= count; index += 1) {
    const { run, steps, fights } = playRun(`sim-${botName}-${index}`, botName, {
      onStep(next, action, step, before) {
        if (next.phase === 'reward' && before.phase !== 'reward') {
          for (const id of next.spoils.cards) cards[id].offered += 1;
          for (const id of next.spoils.keepsakes) keepsakes[id].offered += 1;
        }
        if (next.phase === 'shop' && before.phase !== 'shop') {
          for (const item of next.shop.cards) cards[item.id].offered += 1;
          for (const item of next.shop.keepsakes) keepsakes[item.id].offered += 1;
        }
        if (action.type === 'takeCard') cards[before.spoils.cards[action.index]].picked += 1;
        if (action.type === 'buyCard') cards[before.shop.cards[action.index].id].picked += 1;
        if (action.type === 'takeKeepsake') keepsakes[before.spoils.keepsakes[action.index ?? 0]].picked += 1;
        if (action.type === 'buyKeepsake') keepsakes[before.shop.keepsakes[action.index].id].picked += 1;
        for (const event of step.events) {
          if (event.type === 'play' && before.combat) cards[before.combat.cards[event.uid].id].used += 1;
          if (event.type === 'keepsake' && event.hook) keepsakes[event.id].used += 1;
        }
      },
    });
    const won = run.phase === 'victory';
    result.steps += steps;
    result.fights.push(...fights);
    result.acts[run.act] += 1;
    if (won) result.wins += 1;
    else {
      const last = fights.at(-1);
      const where = last && !last.won ? `a${last.act}:${last.room}` : `a${run.act}:${run.phase}`;
      result.deaths[where] = (result.deaths[where] ?? 0) + 1;
    }
    for (const id of new Set(run.deck.map((card) => card.id))) {
      cards[id].owned += 1;
      if (won) cards[id].ownedWins += 1;
    }
    for (const id of run.keepsakes) {
      keepsakes[id].owned += 1;
      if (won) keepsakes[id].ownedWins += 1;
    }
  }
  return result;
}

const average = (values) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0);
const pct = (part, whole) => (whole ? `${((100 * part) / whole).toFixed(1)}%` : '-');
const band = ([low, high]) => `${Math.round(low * 100)}-${Math.round(high * 100)}%`;
const pad = (text, width) => String(text).padEnd(width);
const padLeft = (text, width) => String(text).padStart(width);

function inBand(value, [low, high]) {
  return value >= low && value <= high;
}

/** The whole report as lines of text, plus the list of missed targets. */
export function buildReport(results, cards, keepsakes, runs) {
  const lines = [];
  const missed = [];
  const say = (line = '') => lines.push(line);
  say(`Tidelamp balance: ${runs} runs per bot, seeds sim-<bot>-1..${runs}`);
  say('');
  say(`${pad('bot', 12)}${padLeft('wins', 6)}${padLeft('rate', 8)}  ${pad('target', 10)}  reached act 2/3  deaths (act:room)`);
  for (const result of results) {
    const rate = result.wins / result.runs;
    const target = result.bot === 'generalist' ? TARGETS.generalist : result.bot === 'random' ? TARGETS.random : TARGETS.archetype;
    const ok = inBand(rate, target);
    if (!ok) missed.push(`${result.bot} wins ${pct(result.wins, result.runs)}, target ${band(target)}`);
    const reached2 = result.acts[2] + result.acts[3];
    const deaths = Object.entries(result.deaths).sort((a, b) => b[1] - a[1]).map(([where, n]) => `${where} ${n}`).join(', ');
    say(`${pad(result.bot, 12)}${padLeft(result.wins, 6)}${padLeft(pct(result.wins, result.runs), 8)}  ${pad(band(target), 10)}${ok ? ' ' : '!'} ${padLeft(`${pct(reached2, result.runs)}/${pct(result.acts[3], result.runs)}`, 15)}  ${deaths}`);
  }
  say('');

  const playedFights = results.filter((result) => result.bot !== 'random').flatMap((result) => result.fights);
  const turns = (filter) => playedFights.filter(filter).map((fight) => fight.turns);
  const act1 = average(turns((fight) => fight.act === 1 && fight.room === 'fight'));
  if (!inBand(act1, TARGETS.act1Fight)) missed.push(`act 1 fights last ${act1.toFixed(1)} turns, target 3-5`);
  say(`Fight length, heuristic bots (turns):  act 1 fights ${act1.toFixed(1)} (target 3-5)`);
  for (const act of [1, 2, 3]) {
    const boss = average(turns((fight) => fight.act === act && fight.room === 'boss'));
    const elite = average(turns((fight) => fight.act === act && fight.room === 'elite'));
    const fight = average(turns((fight) => fight.act === act && fight.room === 'fight'));
    if (boss && !inBand(boss, TARGETS.boss)) missed.push(`act ${act} boss lasts ${boss.toFixed(1)} turns, target 7-12`);
    say(`  act ${act}: fights ${fight.toFixed(1)}, elites ${elite.toFixed(1)}, boss ${boss ? boss.toFixed(1) : '-'} (target 7-12)`);
  }
  say('');

  const totalRuns = results.reduce((sum, result) => sum + result.runs, 0);
  const totalWins = results.reduce((sum, result) => sum + result.wins, 0);
  const baseline = totalWins / totalRuns;
  const draftable = new Set(draftableCards().map((card) => card.id));
  const flags = [];
  say(`Cards (all bots; win% when owned against ${pct(totalWins, totalRuns)} overall)`);
  say(`${pad('card', 18)}${pad('rarity', 10)}${pad('arche', 10)}${padLeft('offered', 8)}${padLeft('picked', 8)}${padLeft('pick%', 8)}${padLeft('owned', 7)}${padLeft('win%', 8)}${padLeft('plays', 8)}`);
  for (const id of CARD_IDS) {
    const def = getCardDef(id);
    const row = cards[id];
    say(`${pad(id, 18)}${pad(def.rarity, 10)}${pad(def.arche, 10)}${padLeft(row.offered, 8)}${padLeft(row.picked, 8)}${padLeft(pct(row.picked, row.offered), 8)}${padLeft(row.owned, 7)}${padLeft(pct(row.ownedWins, row.owned), 8)}${padLeft(row.used, 8)}`);
    if (row.used === 0 && !['barnacleCrust', 'silt', 'wreckScar'].includes(id)) flags.push(`card ${id} was never played`);
    if (draftable.has(id) && row.offered > 40) {
      const pick = row.picked / row.offered;
      if (pick < 0.05) flags.push(`card ${id} is almost never picked (${pct(row.picked, row.offered)})`);
      if (row.owned >= 30 && baseline > 0.05 && row.ownedWins / row.owned > baseline * 2.2) flags.push(`card ${id} wins far above the rest when owned (${pct(row.ownedWins, row.owned)})`);
    }
  }
  say('');
  say('Keepsakes (all bots)');
  say(`${pad('keepsake', 18)}${pad('rarity', 10)}${padLeft('offered', 8)}${padLeft('taken', 8)}${padLeft('take%', 8)}${padLeft('owned', 7)}${padLeft('win%', 8)}${padLeft('triggers', 10)}`);
  for (const id of KEEPSAKE_IDS) {
    const def = getKeepsakeDef(id);
    const row = keepsakes[id];
    say(`${pad(id, 18)}${pad(def.rarity, 10)}${padLeft(row.offered, 8)}${padLeft(row.picked, 8)}${padLeft(pct(row.picked, row.offered), 8)}${padLeft(row.owned, 7)}${padLeft(pct(row.ownedWins, row.owned), 8)}${padLeft(def.hooks ? row.used : 'passive', 10)}`);
    if (def.hooks && row.owned > 0 && row.used === 0) flags.push(`keepsake ${id} was owned but never triggered`);
    if (def.rarity !== 'starter' && row.owned === 0) flags.push(`keepsake ${id} was never owned`);
  }
  say('');
  say(flags.length ? `Flags:\n${flags.map((flag) => `  - ${flag}`).join('\n')}` : 'Flags: none');
  say(missed.length ? `Missed targets:\n${missed.map((line) => `  - ${line}`).join('\n')}` : 'Targets: all met');
  return { lines, missed, flags };
}

function main() {
  const runs = Number(option('--runs', 200));
  const bots = option('--bots', BOT_NAMES.join(',')).split(',');
  const cards = tally(CARD_IDS);
  const keepsakes = tally(KEEPSAKE_IDS);
  const started = Date.now();
  const results = bots.map((bot) => simulateBot(bot, runs, cards, keepsakes));
  const { lines, missed } = buildReport(results, cards, keepsakes, runs);
  lines.push('', `${results.reduce((sum, result) => sum + result.steps, 0)} actions in ${((Date.now() - started) / 1000).toFixed(1)} s`);
  console.log(lines.join('\n'));
  const md = option('--md', null);
  if (md) {
    mkdirSync(dirname(md), { recursive: true });
    writeFileSync(md, `# Balance report\n\n\`\`\`\n${lines.join('\n')}\n\`\`\`\n`);
  }
  if (process.argv.includes('--strict') && missed.length > 0) process.exitCode = 1;
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('tools/simulateRuns.ts')) main();

export { ARCHETYPE_BOTS };

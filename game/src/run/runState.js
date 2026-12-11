// A run from harbour to the Far Beacon: (run, action) -> { run, events }, pure like the combat engine.
// It owns the deck, HP, brass, keepsakes, the act's sea chart and the keeper's position, opens rooms,
// forwards combat actions to the combat engine, rolls spoils, and ends the run in victory or defeat.

import { createStreams, randomInt, seedFromText, seedLabel } from '../core/seededRandom.js';
import { STARTING_DECK, getCardDef, canUpgrade } from '../data/cardLibrary.js';
import { ENCOUNTERS } from '../data/enemyRoster.js';
import { dispatchCombat, startCombat } from '../combat/turnFlow.js';
import { generateSeaChart, reachableFrom } from './seaChartGenerator.js';
import { rollSpoils } from './rewards.js';
import { restHealAmount } from './restSite.js';

export const KEEPER_HP = 72;
export const FINAL_ACT = 1;
const FIGHT_ROOMS = new Set(['fight', 'elite', 'boss']);

/** A new run from a seed (number or text). */
export function createRun(seed, options = {}) {
  const rng = createStreams(seed);
  const run = {
    seed: typeof seed === 'number' ? seed : String(seed),
    seedLabel: seedLabel(seedFromText(seed)),
    rng,
    act: 1,
    floor: 0,
    hp: KEEPER_HP,
    maxHp: KEEPER_HP,
    brass: 99,
    deck: STARTING_DECK.map((id) => ({ id, up: false })),
    keepsakes: ['tinLantern'],
    usedOnce: [],
    chart: null,
    position: null,
    visited: [],
    phase: 'chart',
    room: null,
    combat: null,
    spoils: null,
    stats: { floors: 0, fights: 0, elites: 0, bosses: 0, damageDealt: 0, damageTaken: 0, cardsPlayed: 0, turns: 0, cardsAdded: 0 },
    roomTypes: options.roomTypes ?? null,
  };
  run.chart = generateSeaChart(run.rng, run.act, { roomTypes: run.roomTypes ?? undefined });
  return run;
}

/** Apply one run action. The input run is never changed. */
export function dispatchRun(run, action) {
  const next = structuredClone(run);
  const events = [];
  const handler = RUN_ACTIONS[action.type];
  if (!handler) throw new Error(`runState: unknown action ${action.type}`);
  handler(next, action, events);
  return { run: next, events };
}

/** Islands reachable now (only on the chart). */
export function reachableNodes(run) {
  return run.phase === 'chart' ? reachableFrom(run.chart, run.position) : [];
}

/** The node object for an id, the boss included. */
export function chartNode(run, id) {
  return id === 'boss' ? run.chart.boss : run.chart.nodes[id];
}

const RUN_ACTIONS = {
  travel(run, action, events) {
    if (!reachableNodes(run).includes(action.node)) {
      events.push({ type: 'illegal', reason: 'That island is out of reach' });
      return;
    }
    run.position = action.node;
    run.visited.push(action.node);
    run.floor += 1;
    run.stats.floors += 1;
    const node = chartNode(run, action.node);
    run.room = { type: node.room, node: action.node };
    events.push({ type: 'enterRoom', room: node.room, node: action.node });
    if (FIGHT_ROOMS.has(node.room)) openCombat(run, node.room, events);
    else if (node.room === 'rest') run.phase = 'rest';
    else if (node.room === 'treasure') {
      run.phase = 'reward';
      run.spoils = rollSpoils(run.rng, 'treasure', run.keepsakes);
    } else {
      run.phase = 'reward';
      run.spoils = rollSpoils(run.rng, 'fight', run.keepsakes);
      run.spoils.room = node.room;
    }
  },
  combat(run, action, events) {
    if (run.phase !== 'combat') return;
    const result = dispatchCombat(run.combat, action.action, { frames: true });
    run.combat = result.state;
    events.push(...result.events);
    settleCombat(run, events);
  },
  takeCard(run, action, events) {
    if (run.phase !== 'reward' || run.spoils.taken.card) return;
    const id = run.spoils.cards[action.index];
    if (!id) return;
    run.deck.push({ id, up: false });
    run.spoils.taken.card = true;
    run.stats.cardsAdded += 1;
    events.push({ type: 'cardAdded', id });
  },
  skipCards(run) {
    if (run.phase === 'reward') run.spoils.taken.card = true;
  },
  takeBrass(run, action, events) {
    if (run.phase !== 'reward' || run.spoils.taken.brass) return;
    run.brass += run.spoils.brass;
    run.spoils.taken.brass = true;
    events.push({ type: 'brass', amount: run.spoils.brass });
  },
  takeKeepsake(run, action, events) {
    if (run.phase !== 'reward' || run.spoils.taken.keepsake || !run.spoils.keepsake) return;
    run.keepsakes.push(run.spoils.keepsake);
    run.spoils.taken.keepsake = true;
    events.push({ type: 'keepsake', id: run.spoils.keepsake });
  },
  restHeal(run, action, events) {
    if (run.phase !== 'rest') return;
    const amount = Math.min(run.maxHp - run.hp, restHealAmount(run));
    run.hp += amount;
    events.push({ type: 'heal', amount });
    leaveRoom(run, events);
  },
  restUpgrade(run, action, events) {
    if (run.phase !== 'rest') return;
    const card = run.deck[action.index];
    if (!card || card.up || !canUpgrade(card.id)) {
      events.push({ type: 'illegal', reason: 'That card cannot be upgraded' });
      return;
    }
    card.up = true;
    events.push({ type: 'upgrade', id: card.id, name: getCardDef(card.id, true).name });
    leaveRoom(run, events);
  },
  leave(run, action, events) {
    if (run.phase === 'reward') {
      if (run.spoils.brass > 0 && !run.spoils.taken.brass) RUN_ACTIONS.takeBrass(run, action, events);
      leaveRoom(run, events);
    }
  },
  abandon(run, action, events) {
    run.phase = 'defeat';
    run.combat = null;
    events.push({ type: 'abandon' });
  },
};

function openCombat(run, room, events) {
  const pool = ENCOUNTERS[run.act]?.[encounterKind(run, room)] ?? ENCOUNTERS[1].easy;
  const encounter = pool[randomInt(run.rng, 'map', pool.length)];
  const result = startCombat({
    deck: run.deck, keepsakes: run.keepsakes, hp: run.hp, maxHp: run.maxHp, encounter, rng: run.rng,
    act: run.act, floor: run.floor, usedOnce: run.usedOnce,
  }, { frames: true });
  run.combat = result.state;
  run.phase = 'combat';
  events.push(...result.events);
  settleCombat(run, events);
}

function encounterKind(run, room) {
  if (room === 'boss' || room === 'elite') return room;
  return run.stats.fights < 2 ? 'easy' : 'hard';
}

/** After any combat step: carry results back to the run and move on when the fight is over. */
function settleCombat(run, events) {
  const combat = run.combat;
  if (combat.phase !== 'won' && combat.phase !== 'lost') return;
  run.hp = Math.max(0, combat.player.hp);
  run.usedOnce = [...combat.usedOnce];
  run.rng = combat.rng;
  for (const key of ['damageDealt', 'damageTaken', 'cardsPlayed', 'turns']) run.stats[key] += combat.stats[key];
  const room = run.room.type;
  if (combat.phase === 'lost') {
    run.phase = 'defeat';
    events.push({ type: 'runLost' });
    return;
  }
  run.stats.fights += 1;
  if (room === 'elite') run.stats.elites += 1;
  if (room === 'boss') run.stats.bosses += 1;
  run.spoils = rollSpoils(run.rng, room, run.keepsakes);
  run.phase = 'reward';
  events.push({ type: 'spoils', room });
}

function leaveRoom(run, events) {
  const wasBoss = run.room?.type === 'boss';
  run.room = null;
  run.spoils = null;
  run.combat = null;
  if (wasBoss && run.act >= FINAL_ACT) {
    run.phase = 'victory';
    events.push({ type: 'runWon' });
    return;
  }
  run.phase = 'chart';
  events.push({ type: 'chart' });
}

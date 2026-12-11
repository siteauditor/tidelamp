// A run from harbour to the Far Beacon: (run, action) -> { run, events }, pure like the combat engine.
// It owns the deck, HP, pearls, keepsakes, the act's sea chart and the keeper's position; it opens rooms
// (fights, the market, unknown islands, rest, wrecks, the boss), forwards combat actions to the combat engine,
// rolls spoils, carries the keeper across three acts, and ends the run in victory or defeat.

import { createStreams, randomInt, seedFromText, seedLabel } from '../core/seededRandom.js';
import { STARTING_DECK } from '../data/cardLibrary.js';
import { ENCOUNTERS } from '../data/enemyRoster.js';
import { getEventDef } from '../data/events.js';
import { dispatchCombat, startCombat } from '../combat/turnFlow.js';
import { generateSeaChart, reachableFrom } from './seaChartGenerator.js';
import { rollSpoils } from './rewards.js';
import { restHealAmount } from './restSite.js';
import { purchaseBlocker, removalPrice, stockShop } from './shop.js';
import { applyEventChoice, choiceBlocker, rollEvent } from './eventRoom.js';
import { addCard, changeHp, changePearls, gainKeepsake, removeCard, upgradeCard } from './runLedger.js';

export const RUN_VERSION = 2;
export const KEEPER_HP = 72;
export const STARTING_PEARLS = 99;
export const FINAL_ACT = 3;
/** Share of max HP the keeper recovers rowing between acts. */
export const ACT_HEAL_SHARE = 0.3;
const FIGHT_ROOMS = new Set(['fight', 'elite', 'boss']);

/** A new run from a seed (number or text). `options.roomTypes` limits the chart's rooms (for tests). */
export function createRun(seed, options = {}) {
  const rng = createStreams(seed);
  const run = {
    version: RUN_VERSION,
    seed: typeof seed === 'number' ? seed : String(seed),
    seedLabel: seedLabel(seedFromText(seed)),
    rng,
    act: 1,
    floor: 0,
    hp: KEEPER_HP,
    maxHp: KEEPER_HP,
    pearls: STARTING_PEARLS,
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
    shop: null,
    event: null,
    pick: null,
    removals: 0,
    pity: { rare: 0 },
    seenEvents: [],
    actFights: 0,
    stats: {
      floors: 0, fights: 0, elites: 0, bosses: 0, damageDealt: 0, damageTaken: 0, cardsPlayed: 0, turns: 0, cardsAdded: 0, cardsRemoved: 0,
    },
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

/** Whether the run is over, either way. */
export function runOver(run) {
  return run.phase === 'victory' || run.phase === 'defeat';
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
    else if (node.room === 'shop') {
      run.shop = stockShop(run);
      run.phase = 'shop';
    } else if (node.room === 'event') {
      run.event = rollEvent(run);
      run.phase = 'event';
    } else {
      run.spoils = rollSpoils(run.rng, 'treasure', run.keepsakes, run.pity);
      run.phase = 'reward';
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
    addCard(run, id, events);
    run.spoils.taken.card = true;
  },
  skipCards(run) {
    if (run.phase === 'reward') run.spoils.taken.card = true;
  },
  takePearls(run, action, events) {
    if (run.phase !== 'reward' || run.spoils.taken.pearls) return;
    changePearls(run, run.spoils.pearls, events);
    run.spoils.taken.pearls = true;
  },
  takeKeepsake(run, action, events) {
    const id = run.spoils?.keepsakes?.[action.index ?? 0];
    if (run.phase !== 'reward' || run.spoils.taken.keepsake || !id) return;
    gainKeepsake(run, id, events);
    run.spoils.taken.keepsake = true;
  },
  restHeal(run, action, events) {
    if (run.phase !== 'rest') return;
    changeHp(run, restHealAmount(run), events);
    leaveRoom(run, events);
  },
  restUpgrade(run, action, events) {
    if (run.phase !== 'rest') return;
    if (!upgradeCard(run, action.index, events)) {
      events.push({ type: 'illegal', reason: 'That card cannot be upgraded' });
      return;
    }
    leaveRoom(run, events);
  },
  buyCard(run, action, events) {
    if (run.phase !== 'shop' || purchaseBlocker(run, 'card', action.index)) return;
    const item = run.shop.cards[action.index];
    changePearls(run, -item.price, events);
    addCard(run, item.id, events);
    item.sold = true;
  },
  buyKeepsake(run, action, events) {
    if (run.phase !== 'shop' || purchaseBlocker(run, 'keepsake', action.index)) return;
    const item = run.shop.keepsakes[action.index];
    changePearls(run, -item.price, events);
    gainKeepsake(run, item.id, events);
    item.sold = true;
  },
  buyRemoval(run) {
    if (run.phase !== 'shop' || purchaseBlocker(run, 'removal')) return;
    run.pick = { kind: 'remove', source: 'shop' };
  },
  pickCard(run, action, events) {
    const pick = run.pick;
    if (!pick) return;
    if (pick.kind === 'remove') {
      if (!removeCard(run, action.index, events)) return;
      if (pick.source === 'shop') {
        changePearls(run, -run.shop.removePrice, events);
        run.shop.removed = true;
        run.removals += 1;
        run.shop.removePrice = removalPrice(run);
      }
    } else if (!upgradeCard(run, action.index, events)) {
      events.push({ type: 'illegal', reason: 'That card cannot be upgraded' });
      return;
    }
    run.pick = null;
  },
  cancelPick(run) {
    if (run.pick?.source === 'shop') run.pick = null;
  },
  eventChoice(run, action, events) {
    if (run.phase !== 'event' || run.event.chosen !== null) return;
    const choice = getEventDef(run.event.id).choices[action.index];
    if (!choice || choiceBlocker(run, choice)) return;
    const next = applyEventChoice(run, action.index, events);
    if (next.pick) run.pick = { kind: next.pick, source: 'event' };
    if (next.fight) openCombat(run, 'event', events, next.fight.bonusPearls ?? 0);
  },
  leave(run, action, events) {
    if (run.pick) return;
    if (run.phase === 'reward') {
      if (run.spoils.pearls > 0 && !run.spoils.taken.pearls) RUN_ACTIONS.takePearls(run, action, events);
      leaveRoom(run, events);
    } else if (run.phase === 'shop' || (run.phase === 'event' && run.event.chosen !== null)) {
      leaveRoom(run, events);
    }
  },
  nextAct(run, action, events) {
    if (run.phase !== 'actEnd') return;
    run.act += 1;
    run.position = null;
    run.visited = [];
    run.actFights = 0;
    run.chart = generateSeaChart(run.rng, run.act, { roomTypes: run.roomTypes ?? undefined });
    changeHp(run, Math.round(run.maxHp * ACT_HEAL_SHARE), events);
    run.phase = 'chart';
    events.push({ type: 'actStart', act: run.act });
  },
  abandon(run, action, events) {
    run.phase = 'defeat';
    run.combat = null;
    events.push({ type: 'abandon' });
  },
};

function openCombat(run, room, events, bonusPearls = 0) {
  const kind = encounterKind(run, room);
  const pool = ENCOUNTERS[run.act][kind];
  const encounter = pool[randomInt(run.rng, 'map', pool.length)];
  const result = startCombat({
    deck: run.deck, keepsakes: run.keepsakes, hp: run.hp, maxHp: run.maxHp, encounter, rng: run.rng,
    act: run.act, floor: run.floor, usedOnce: run.usedOnce,
  }, { frames: true });
  run.combat = result.state;
  run.room.fight = room;
  run.room.bonusPearls = bonusPearls;
  run.phase = 'combat';
  events.push(...result.events);
  settleCombat(run, events);
}

function encounterKind(run, room) {
  if (room === 'boss' || room === 'elite') return room;
  if (room === 'event') return 'easy';
  return run.actFights < 2 ? 'easy' : 'hard';
}

/** After any combat step: carry results back to the run and move on when the fight is over. */
function settleCombat(run, events) {
  const combat = run.combat;
  if (combat.phase !== 'won' && combat.phase !== 'lost') return;
  run.hp = Math.max(0, combat.player.hp);
  run.usedOnce = [...combat.usedOnce];
  run.rng = combat.rng;
  for (const key of ['damageDealt', 'damageTaken', 'cardsPlayed', 'turns']) run.stats[key] += combat.stats[key];
  if (combat.phase === 'lost') {
    run.phase = 'defeat';
    events.push({ type: 'runLost' });
    return;
  }
  const room = run.room.fight;
  run.stats.fights += 1;
  if (room === 'fight') run.actFights += 1;
  if (room === 'elite') run.stats.elites += 1;
  if (room === 'boss') run.stats.bosses += 1;
  run.spoils = rollSpoils(run.rng, room, run.keepsakes, run.pity);
  run.spoils.pearls += run.room.bonusPearls ?? 0;
  run.phase = 'reward';
  events.push({ type: 'spoils', room });
}

function leaveRoom(run, events) {
  const wasBoss = run.room?.type === 'boss';
  run.room = null;
  run.spoils = null;
  run.combat = null;
  run.shop = null;
  run.event = null;
  run.pick = null;
  if (wasBoss) {
    run.phase = run.act >= FINAL_ACT ? 'victory' : 'actEnd';
    events.push({ type: run.act >= FINAL_ACT ? 'runWon' : 'actEnd', act: run.act });
    return;
  }
  run.phase = 'chart';
  events.push({ type: 'chart' });
}

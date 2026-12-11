// Bots that play whole runs through the real run and combat engines, for the fuzz test, the full-run tests and
// the balance simulator. A bot answers five questions: which island, which combat action, which reward card,
// what to do at a rest, a market or an unknown island. Every choice is drawn from the bot's own seeded stream,
// so a (seed, bot) pair always plays the same run.

import { createRun, dispatchRun, reachableNodes, runOver, chartNode } from '../game/src/run/runState.js';
import { legalActions } from '../game/src/combat/turnFlow.js';
import { dispatchCombat } from '../game/src/combat/turnFlow.js';
import { livingEnemies } from '../game/src/combat/combatState.js';
import { previewIntent } from '../game/src/combat/enemyIntents.js';
import { createStreams, nextFloat, randomInt } from '../game/src/core/seededRandom.js';
import { getCardDef } from '../game/src/data/cardLibrary.js';
import { getEventDef } from '../game/src/data/events.js';
import { choiceBlocker } from '../game/src/run/eventRoom.js';
import { purchaseBlocker } from '../game/src/run/shop.js';
import { upgradableIndexes } from '../game/src/run/restSite.js';

const RARITY_VALUE = { basic: 0, common: 3, uncommon: 5, rare: 8 };
const ARCHETYPE_BOTS = ['surge', 'salvage', 'brine', 'lamp'];

/** Turns after which a bot treats a fight as a stalemate and abandons the run. */
export const STALL_TURNS = 60;

/** Every bot the simulator knows, by name. */
export const BOT_NAMES = Object.freeze(['generalist', ...ARCHETYPE_BOTS, 'random']);

/** How good a combat state looks to a careful player: enemies down, damage avoided, engines built. */
export function scoreCombat(state) {
  if (state.phase === 'won') return 1e6 + state.player.hp * 10;
  if (state.phase === 'lost') return -1e6;
  const enemies = livingEnemies(state);
  let incoming = 0;
  let enemyValue = 0;
  for (const enemy of enemies) {
    enemyValue += enemy.hp - enemy.statuses.brine * 1.6 - enemy.statuses.soaked * 2 - enemy.statuses.rusted * 1.5;
    const preview = previewIntent(state, enemy);
    if (preview.damage !== null) incoming += preview.damage * preview.hits;
  }
  const blocked = Math.max(0, incoming - state.player.guard);
  return -enemyValue * 1.0 - enemies.length * 9 - blocked * 1.4 + state.player.hp * 1.2
    + state.player.statuses.kindle * 4 + state.powers.length * 7 + state.energyBonus * 3 + state.drawBonus * 2;
}

/**
 * The greedy one-step choice: the play that scores best; when nothing beats standing still, moor the most
 * useful card left (a Guard card when a big hit is coming), then end the turn.
 */
export function greedyCombatAction(state) {
  const options = legalActions(state).filter((action) => action.type === 'play');
  let best = null;
  let bestScore = scoreCombat(state) + 0.5;
  for (const action of options) {
    const { state: after } = dispatchCombat(state, action);
    const score = scoreCombat(after);
    if (score > bestScore) {
      bestScore = score;
      best = action;
    }
  }
  if (best) return best;
  // Nothing helps alone: look one play further, so Guard before a strike into Barnacled counts as a plan.
  for (const first of options) {
    const { state: middle } = dispatchCombat(state, first);
    if (middle.phase !== 'player') continue;
    for (const second of legalActions(middle).filter((action) => action.type === 'play')) {
      const score = scoreCombat(dispatchCombat(middle, second).state);
      if (score > bestScore + 2) {
        bestScore = score;
        best = first;
      }
    }
  }
  if (best) return best;
  const unmoored = state.zones.hand.filter((uid) => uid !== state.moored && !getCardDef(state.cards[uid].id).unplayable);
  if (!state.moorUsed && unmoored.length > 0) {
    const bigHitComing = livingEnemies(state).some((enemy) => previewIntent(state, enemy).next);
    const value = (uid) => {
      const def = getCardDef(state.cards[uid].id, state.cards[uid].up);
      const guards = (def.fx ?? []).some((effect) => effect.op === 'guard');
      return (bigHitComing && guards ? 20 : 0) + (RARITY_VALUE[def.rarity] ?? 0) + (typeof def.cost === 'number' ? def.cost : 2);
    };
    const pick = unmoored.sort((a, b) => value(b) - value(a))[0];
    return { type: 'moor', uid: pick };
  }
  return { type: 'endTurn' };
}

function cardValue(id, archetype, deck = []) {
  const def = getCardDef(id);
  let value = RARITY_VALUE[def.rarity] ?? 0;
  if (archetype && def.arche === archetype) value += 6;
  if (archetype && def.arche === 'glue') value += 2;
  if (archetype && def.arche !== archetype && def.arche !== 'glue' && def.arche !== 'neutral') value -= 3;
  if (!archetype && ARCHETYPE_BOTS.includes(def.arche)) {
    // The generalist leans into whatever its deck already leans toward, as a player would.
    const kin = deck.filter((card) => getCardDef(card.id).arche === def.arche).length;
    value += 1.5 * Math.min(3, kin);
  }
  if ((def.fx ?? []).some((effect) => effect.op === 'attack' && effect.to === 'all')) value += 1;
  if (def.type === 'power') value += 1;
  return value;
}

/** A bot by name: answers for each decision the run asks of it. */
export function makeBot(name, seed) {
  const rng = createStreams(`bot:${name}:${seed}`);
  const random = name === 'random';
  const archetype = ARCHETYPE_BOTS.includes(name) ? name : null;
  const roll = () => nextFloat(rng, 'map');
  return {
    name,
    chooseNode(run, nodes) {
      if (random) return nodes[randomInt(rng, 'map', nodes.length)];
      const hpShare = run.hp / run.maxHp;
      const want = (room) => {
        if (room === 'rest') return hpShare < 0.55 ? 9 : 2;
        if (room === 'elite') return hpShare > 0.75 ? 6 : -4;
        if (room === 'shop') return run.pearls >= 140 ? 7 : 0;
        if (room === 'treasure') return 8;
        if (room === 'event') return 4;
        if (room === 'boss') return 10;
        return 3;
      };
      const scored = nodes.map((id) => ({ id, score: want(chartNode(run, id).room) + roll() }));
      return scored.sort((a, b) => b.score - a.score)[0].id;
    },
    chooseCombatAction(state) {
      if (!random) return greedyCombatAction(state);
      const actions = legalActions(state);
      const plays = actions.filter((action) => action.type !== 'endTurn');
      if (plays.length === 0 || roll() < 0.2) return { type: 'endTurn' };
      return plays[randomInt(rng, 'combat', plays.length)];
    },
    chooseReward(run, cards) {
      if (random) return roll() < 0.3 ? -1 : randomInt(rng, 'rewards', cards.length);
      const scored = cards.map((id, index) => ({ index, value: cardValue(id, archetype, run.deck) + roll() }));
      const best = scored.sort((a, b) => b.value - a.value)[0];
      const limit = archetype ? 4 : 3;
      return best && (best.value >= limit || run.deck.length < 14) ? best.index : -1;
    },
    chooseRest(run) {
      const canUpgrade = upgradableIndexes(run).length > 0;
      if (random) return canUpgrade && roll() < 0.5 ? 'upgrade' : 'heal';
      return run.hp / run.maxHp < 0.6 || !canUpgrade ? 'heal' : 'upgrade';
    },
    chooseUpgrade(run, indexes) {
      if (random) return indexes[randomInt(rng, 'rewards', indexes.length)];
      return indexes.map((index) => ({ index, value: cardValue(run.deck[index].id, archetype) + roll() })).sort((a, b) => b.value - a.value)[0].index;
    },
    chooseRemoval(run) {
      const order = ['wreckScar', 'oarStrike', 'shellGuard'];
      for (const id of order) {
        const index = run.deck.findIndex((card) => card.id === id);
        if (index >= 0) return index;
      }
      return 0;
    },
    shopActions(run) {
      if (random) return roll() < 0.5 ? [{ type: 'buyCard', index: randomInt(rng, 'rewards', 5) }] : [];
      const actions = [];
      if (!purchaseBlocker(run, 'removal') && run.deck.some((card) => card.id === 'oarStrike' || card.id === 'wreckScar')) actions.push({ type: 'buyRemoval' });
      run.shop.keepsakes.forEach((item, index) => actions.push({ type: 'buyKeepsake', index }));
      run.shop.cards.forEach((item, index) => { if (cardValue(item.id, archetype, run.deck) >= 6) actions.push({ type: 'buyCard', index }); });
      return actions;
    },
    chooseEvent(run) {
      const choices = getEventDef(run.event.id).choices;
      const open = choices.map((choice, index) => ({ choice, index })).filter(({ choice }) => !choiceBlocker(run, choice));
      if (random) return open[randomInt(rng, 'events', open.length)].index;
      const hpShare = run.hp / run.maxHp;
      const value = ({ choice }) => choice.effects.reduce((sum, effect) => {
        if (effect.op === 'hp') return sum + (effect.n > 0 ? effect.n * (hpShare < 0.6 ? 1 : 0.3) : effect.n * (hpShare < 0.5 ? 2 : 0.8));
        if (effect.op === 'maxHp') return sum + effect.n;
        if (effect.op === 'pearls') return sum + effect.n * 0.12;
        if (effect.op === 'keepsake') return sum + 12;
        if (effect.op === 'addCard') return sum + (effect.id === 'wreckScar' ? -6 : effect.rarity === 'rare' ? 9 : 3);
        if (effect.op === 'pick') return sum + 7;
        if (effect.op === 'upgradeRandom') return sum + 8;
        if (effect.op === 'fight') return sum + (hpShare > 0.6 ? 6 : -10);
        return sum;
      }, 0) + roll();
      return open.sort((a, b) => value(b) - value(a))[0].index;
    },
  };
}

/** The next run action a bot takes, or null when the run is over. */
export function botRunAction(run, bot) {
  if (runOver(run)) return null;
  if (run.pick) {
    if (run.pick.kind === 'remove') return { type: 'pickCard', index: bot.chooseRemoval(run) };
    return { type: 'pickCard', index: bot.chooseUpgrade(run, upgradableIndexes(run)) };
  }
  switch (run.phase) {
    case 'chart': return { type: 'travel', node: bot.chooseNode(run, reachableNodes(run)) };
    case 'combat':
      // A fight no side can finish (say, Guard against Guard at 1 HP): give up the run as a player would.
      if (run.combat.turn > STALL_TURNS) return { type: 'abandon' };
      return { type: 'combat', action: bot.chooseCombatAction(run.combat) };
    case 'reward': {
      if (!run.spoils.taken.keepsake && run.spoils.keepsakes.length > 0) return { type: 'takeKeepsake', index: 0 };
      if (!run.spoils.taken.card && run.spoils.cards.length > 0) {
        const index = bot.chooseReward(run, run.spoils.cards);
        return index < 0 ? { type: 'skipCards' } : { type: 'takeCard', index };
      }
      return { type: 'leave' };
    }
    case 'rest': {
      if (bot.chooseRest(run) === 'heal') return { type: 'restHeal' };
      return { type: 'restUpgrade', index: bot.chooseUpgrade(run, upgradableIndexes(run)) };
    }
    case 'shop': {
      const next = bot.shopActions(run).find((action) => {
        const kind = action.type === 'buyCard' ? 'card' : action.type === 'buyKeepsake' ? 'keepsake' : 'removal';
        return !purchaseBlocker(run, kind, action.index ?? 0);
      });
      return next ?? { type: 'leave' };
    }
    case 'event': return run.event.chosen === null ? { type: 'eventChoice', index: bot.chooseEvent(run) } : { type: 'leave' };
    case 'actEnd': return { type: 'nextAct' };
    default: throw new Error(`runBots: no move for phase ${run.phase}`);
  }
}

/**
 * Play one whole run. `onStep(run, action, result)` runs after every action (the fuzz test's invariant checks).
 * Returns the final run, the number of actions, and per-fight records { act, room, turns }.
 */
export function playRun(seed, botName, options = {}) {
  const bot = makeBot(botName, seed);
  let run = createRun(seed);
  const fights = [];
  let steps = 0;
  const limit = options.maxSteps ?? 6000;
  for (let action = botRunAction(run, bot); action; action = botRunAction(run, bot)) {
    const before = run;
    const result = dispatchRun(run, action);
    run = result.run;
    steps += 1;
    options.onStep?.(run, action, result, before);
    if (before.phase === 'combat' && run.phase !== 'combat') {
      fights.push({ act: before.act, room: before.room.fight, turns: (run.combat ?? before.combat).turn, won: run.phase !== 'defeat' });
    }
    if (steps > limit) throw new Error(`runBots: run ${seed} with ${botName} took more than ${limit} actions`);
  }
  return { run, steps, fights };
}

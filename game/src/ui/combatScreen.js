// The combat screen: lays out the table from real components and replays the engine's events one beat at a
// time from their display frames (cards fly from the deck, hits print numbers, enemies lunge, the tide gauge
// floods or drains), then shows the live state: playable cards, numbers against the chosen target, the
// damage preview on its HP bar, End turn pulsing when nothing else can be played.

import { displayFrame, effectiveCost, livingEnemies } from '../combat/combatState.js';
import { previewCardNumbers } from '../combat/cardEffects.js';
import { legalActions, playBlocker } from '../combat/turnFlow.js';
import { tideBonusApplies } from '../combat/tideCycle.js';
import { getCardDef } from '../data/cardLibrary.js';
import { routeAhead } from '../run/seaChartGenerator.js';
import { createCardElement, updateCardElement } from './cardView.js';
import { createEnemyElement, createKeeperElement, placeFighter, showHpPreview, updateEnemyElement, updateKeeperElement } from './enemyView.js';
import { cardPlacement, placementTransform } from './handLayout.js';
import { energyLanternMarkup, tideGaugeFor } from './tideGauge.js';
import { keepsakeTokenIn, topBarMarkup } from './topBar.js';
import { attachFirstCombatTips } from './firstCombatTips.js';
import { icon } from './inkIcons.js';
import { cardTrail, popNumber, slashAt, stageCentre } from '../fx/damageNumbers.js';
import { shakeScreen } from '../fx/screenShake.js';
import { attachHandInteraction } from './handInteraction.js';

/** Mount the combat screen for the app's current run. */
export function mountCombatScreen(app) {
  const root = document.createElement('div');
  root.className = 'screen combat';
  root.innerHTML = '<div class="fighters"></div><div class="hud-scrim"></div><div class="top-slot"></div><div class="tide-slot"></div>'
    + '<div class="energy-slot"></div>'
    + `<button class="pile deck" data-pile="draw" data-tip="pile:draw" aria-label="Deck">${cardBackStack(3, 'neat')}<span class="count"></span><span class="label">Deck</span></button>`
    + `<button class="pile discard" data-pile="discard" data-tip="pile:discard" aria-label="Discard">${cardBackStack(3, 'loose')}<span class="count"></span><span class="label">Discard</span></button>`
    + `<button class="pile ash" data-pile="exhaust" data-tip="pile:exhaust" aria-label="Ash">${ASH_URN}<span class="count"></span><span class="label">Ash</span></button>`
    + `<button class="tab moor-button" data-action="moor">${icon('anchor')}<span>Moor</span><span class="key">M</span></button>`
    + `<button class="tab accent big end-turn" data-action="endTurn"><span>End turn</span><span class="key">E</span></button>`
    + '<div class="hand"></div><svg class="target-line" viewBox="0 0 1280 800"><path d=""/><path class="head" d=""/></svg>'
    + '<div class="turn-banner"><div class="display"></div><div class="label"></div></div>';
  app.stage.appendChild(root);
  const keeper = createKeeperElement();
  root.querySelector('.fighters').appendChild(keeper);

  const view = {
    root, app, keeper, cardEls: new Map(), enemyEls: new Map(), frame: null, playback: null,
    selected: null, hovered: null, target: null, lastEvent: null,
  };
  view.play = (events) => play(view, events);
  view.finish = () => finishPlayback(view);
  view.refresh = () => renderLive(view);
  view.relayout = () => renderLive(view);
  app.sea.enterCombat(combat(view));
  view.interaction = attachHandInteraction(view);
  renderLive(view);
  followAnchors(view);
  view.tips = attachFirstCombatTips(view);
  view.onKey = (key) => view.tips.onKey(key);
  return view;
}

function combat(view) {
  return view.app.run.combat;
}

/** Every frame while the screen is up, stand each fighter's box where the stage shows that fighter. */
function followAnchors(view) {
  const sea = view.app.sea;
  const step = () => {
    if (!view.root.isConnected) return;
    placeFighter(view.keeper, sea.anchorOf('keeper', 'head'), sea.anchorOf('keeper', 'feet'));
    for (const [uid, element] of view.enemyEls) placeFighter(element, sea.anchorOf(uid, 'head'), sea.anchorOf(uid, 'feet'));
    requestAnimationFrame(step);
  };
  step();
}

/** A small stack of designed card backs: squared up for the deck, scattered for the discard. */
function cardBackStack(count, style) {
  return `<span class="backs ${style}">${Array.from({ length: count }, (unused, index) => `<span class="card-back" style="--i:${index}"></span>`).join('')}</span>`;
}

/** Draw a frame: fighters, piles, energy, tide and the hand, as the engine saw them at one instant. */
export function renderFrame(view, frame, event = null) {
  const { root, app } = view;
  const run = app.run;
  const state = combat(view);
  view.frame = frame;
  root.querySelector('.top-slot').innerHTML = topBarMarkup({ ...run, hp: frame.player.hp }, routeAhead(run.chart, run.position));
  root.querySelector('.tide-slot').innerHTML = tideGaugeFor({ ...state, tide: frame.tide, tideLock: frame.tideLock });
  root.querySelector('.energy-slot').innerHTML = energyLanternMarkup(frame.energy, state.maxEnergy);
  app.sea.setLantern(frame.energy / Math.max(1, state.maxEnergy));
  root.querySelector('.pile.deck .count').textContent = frame.counts.draw;
  root.querySelector('.pile.discard .count').textContent = frame.counts.discard;
  root.querySelector('.pile.ash .count').textContent = frame.counts.exhaust;
  updateKeeperElement(view.keeper, frame.player, frame.powers);
  const row = root.querySelector('.fighters');
  const shownState = { ...state, tide: frame.tide, player: { ...state.player, ...frame.player } };
  for (const enemy of frame.enemies) {
    let element = view.enemyEls.get(enemy.uid);
    if (!element) {
      element = createEnemyElement(enemy);
      view.enemyEls.set(enemy.uid, element);
      row.appendChild(element);
    }
    const full = state.enemies.find((candidate) => candidate.uid === enemy.uid) ?? enemy;
    updateEnemyElement(element, { ...full, ...enemy }, shownState);
  }
  renderHand(view, frame, event);
}

function renderHand(view, frame, event) {
  const handRoot = view.root.querySelector('.hand');
  const state = combat(view);
  for (const [uid, element] of view.cardEls) {
    if (frame.hand.includes(uid)) continue;
    view.cardEls.delete(uid);
    const goingTo = event?.uid === uid && event.type === 'burn' ? 'exhaust' : event?.uid === uid && event.type === 'play' ? 'table' : 'discard';
    const point = PILE_POINTS[goingTo];
    if (goingTo === 'table') {
      const from = stageCentre(view.app.stage, element);
      const target = event.target ? view.app.sea.anchorOf(event.target, 'center') : null;
      cardTrail(view.app.fx, from, target?.visible ? target : { x: point.x + 96, y: point.y + 132 });
    }
    element.style.zIndex = 35;
    element.style.transform = `translate(${point.x}px, ${point.y}px) rotate(${goingTo === 'table' ? 0 : 8}deg) scale(${goingTo === 'table' ? 0.9 : 0.3})`;
    element.style.opacity = goingTo === 'table' ? '1' : '0';
    setTimeout(() => {
      if (goingTo === 'table') {
        element.style.transform = `translate(${PILE_POINTS.discard.x}px, ${PILE_POINTS.discard.y}px) rotate(8deg) scale(0.3)`;
        element.style.opacity = '0';
        setTimeout(() => element.remove(), 260 * view.app.settings.speed);
      } else element.remove();
    }, 240 * view.app.settings.speed);
  }
  const raised = view.selected ?? view.hovered;
  const raisedIndex = raised ? frame.hand.indexOf(raised) : -1;
  frame.hand.forEach((uid, index) => {
    let element = view.cardEls.get(uid);
    if (!element) {
      const card = state.cards[uid];
      element = createCardElement(getCardDef(card.id, card.up), { uid });
      element.style.transform = `translate(${PILE_POINTS.draw.x}px, ${PILE_POINTS.draw.y}px) rotate(-10deg) scale(0.3)`;
      element.classList.add('face-down');
      handRoot.appendChild(element);
      view.cardEls.set(uid, element);
      element.getBoundingClientRect();
      element.classList.remove('face-down');
    }
    const place = cardPlacement(index, frame.hand.length, raisedIndex);
    element.style.transform = placementTransform(place);
    element.style.zIndex = String(place.z);
    element.classList.toggle('is-moored', frame.moored === uid);
    element.classList.toggle('is-selected', view.selected === uid);
    element.classList.toggle('is-hovered', view.hovered === uid);
    let tag = element.querySelector('.moor-tag');
    if (frame.moored === uid && !tag) element.insertAdjacentHTML('beforeend', `<span class="moor-tag">${icon('anchor')}Moored</span>`);
    if (frame.moored !== uid && tag) tag.remove();
  });
}

/** The live state after playback: card numbers and costs, dimming, previews, buttons. */
export function renderLive(view) {
  const state = combat(view);
  if (!state) return;
  renderFrame(view, displayFrame(state));
  const tides = { high: tideBonusApplies(state, 'high', true), low: tideBonusApplies(state, 'low', true) };
  state.zones.hand.forEach((uid, index) => {
    const element = view.cardEls.get(uid);
    const card = state.cards[uid];
    const def = getCardDef(card.id, card.up);
    const targetUid = view.selected === uid ? view.target : null;
    updateCardElement(element, def, { numbers: previewCardNumbers(state, uid, targetUid), tides, cost: effectiveCost(state, uid) });
    const blocker = playBlocker(state, uid);
    element.classList.toggle('is-dim', blocker !== null);
    element.dataset.tip = blocker ? `blocked:${blocker}` : `card:${uid}`;
    let hint = element.querySelector('.key-hint');
    if (!hint && index < 9) element.insertAdjacentHTML('beforeend', `<span class="key-hint">${index + 1}</span>`);
    else if (hint) hint.textContent = String(index + 1);
  });
  const playable = legalActions(state).some((action) => action.type === 'play');
  const endTurn = view.root.querySelector('.end-turn');
  endTurn.classList.toggle('is-ready', state.phase === 'player' && !playable);
  endTurn.disabled = state.phase !== 'player';
  const moor = view.root.querySelector('.moor-button');
  moor.disabled = state.phase !== 'player' || state.moorUsed || !view.selected;
  updatePreview(view);
}

/** Show the selected attack's HP loss on the targeted enemy's bar, computed by trying the play. */
export function updatePreview(view) {
  const state = combat(view);
  for (const [uid, element] of view.enemyEls) {
    const enemy = state.enemies.find((candidate) => candidate.uid === uid);
    let loss = 0;
    if (view.selected && view.target === uid && enemy?.alive) loss = view.interaction.previewLoss(view.selected, uid);
    if (enemy) showHpPreview(element.querySelector('.plate'), enemy, loss);
  }
}

function play(view, events) {
  finishPlayback(view);
  if (events.length === 0) {
    renderLive(view);
    return;
  }
  view.playback = { events, index: 0, timer: null };
  step(view);
}

function step(view) {
  const playback = view.playback;
  if (!playback) return;
  if (playback.index >= playback.events.length) {
    view.playback = null;
    renderLive(view);
    view.app.afterPlayback();
    return;
  }
  const event = playback.events[playback.index];
  playback.index += 1;
  applyEvent(view, event);
  const beat = (BEATS[event.type] ?? 0) * view.app.settings.speed;
  if (beat === 0) step(view);
  else playback.timer = setTimeout(() => step(view), beat);
}

/** Jump to the end of any playback in progress (a new input arrived). */
export function finishPlayback(view) {
  if (!view.playback) return;
  clearTimeout(view.playback.timer);
  view.playback = null;
  renderLive(view);
  view.app.afterPlayback();
}

function fighterElement(view, ref) {
  if (ref === 'player') return view.keeper.querySelector('.plate');
  return view.enemyEls.get(ref)?.querySelector('.figure') ?? null;
}

function applyEvent(view, event) {
  if (event.frame) renderFrame(view, event.frame, event);
  const { app } = view;
  app.sea.combatEvent(event, combat(view));
  // Marks land where the stage shows the fighter (its centre anchor), else on its element.
  const at = (ref, offset = -20) => {
    const anchor = app.sea.anchorOf(ref === 'player' ? 'keeper' : ref, 'center');
    if (anchor?.visible) return { x: anchor.x, y: anchor.y + offset };
    const element = fighterElement(view, ref);
    return element ? stageCentre(app.stage, element, offset) : null;
  };
  if (event.type === 'hit') {
    const point = at(event.target);
    if (point) popNumber(app.fx, point.x, point.y, event.lost > 0 ? event.lost : event.blocked > 0 ? 'Blocked' : 0, event.lost > 0 ? 'damage' : 'blocked');
    if (point && event.lost > 0) slashAt(app.fx, point.x, point.y + 20);
    if (event.target === 'player' && event.lost > 0) shakeScreen(view.root, event.lost / 14, app.settings);
    const enemy = view.enemyEls.get(event.target);
    if (enemy) restartClass(enemy, 'is-hit');
    app.sound('hit');
  } else if (event.type === 'hpLoss') {
    const point = at(event.target);
    if (point && event.amount > 0) popNumber(app.fx, point.x, point.y, event.amount, 'damage');
  } else if (event.type === 'heal') {
    const point = at(event.target);
    if (point && event.amount > 0) popNumber(app.fx, point.x, point.y, `+${event.amount}`, 'heal');
  } else if (event.type === 'guard') {
    const point = at(event.target, 0);
    if (point) popNumber(app.fx, point.x, point.y, `+${event.amount}`, 'guard');
    app.sound('guard');
  } else if (event.type === 'enemyAct') {
    const enemy = view.enemyEls.get(event.uid);
    if (enemy) {
      enemy.classList.add('is-lunging');
      setTimeout(() => enemy.classList.remove('is-lunging'), 160 * app.settings.speed);
    }
  } else if (event.type === 'turn') {
    const banner = view.root.querySelector('.turn-banner');
    banner.querySelector('.display').textContent = event.tide === 'high' ? 'High tide' : 'Low tide';
    banner.querySelector('.label').textContent = `Turn ${event.turn} · ${event.tide === 'high' ? 'Flow' : 'Ebb'} lines are live`;
    banner.classList.toggle('low', event.tide !== 'high');
    restartClass(banner, 'is-shown');
  } else if (event.type === 'phaseTwo') {
    const banner = view.root.querySelector('.turn-banner');
    banner.querySelector('.display').textContent = event.name;
    banner.querySelector('.label').textContent = 'The second phase';
    banner.classList.remove('low');
    restartClass(banner, 'is-shown');
  } else if (event.type === 'keepsake' && event.hook) {
    const token = keepsakeTokenIn(view.root, event.id);
    if (token) restartClass(token, 'is-firing');
  } else if (event.type === 'tide') app.sound('tide');
  else if (event.type === 'draw') app.sound('draw');
  else if (event.type === 'play') app.sound('play');
  view.lastEvent = event;
}

function restartClass(element, name) {
  element.classList.remove(name);
  element.getBoundingClientRect();
  element.classList.add(name);
}

/** Living enemies in table order, for keyboard targeting. */
export function targetOrder(view) {
  return livingEnemies(combat(view)).map((enemy) => enemy.uid);
}

/** Milliseconds each event holds the table before the next, at normal speed. */
const BEATS = {
  draw: 70, discard: 35, play: 200, hit: 240, hpLoss: 240, heal: 160, guard: 110, status: 110, enemyAct: 340, intent: 30,
  tide: 450, turn: 650, death: 300, summon: 300, phaseTwo: 900, shuffle: 220, burn: 200, victory: 600, defeat: 700, create: 120,
  recover: 160, overdraw: 120, fizzle: 120, keepsake: 140, enemyPhase: 120,
};

/** Where cards fly to and from on the stage: the three piles and the middle of the table. */
const PILE_POINTS = { draw: { x: 24, y: 720 }, discard: { x: 1040, y: 690 }, exhaust: { x: 1170, y: 690 }, table: { x: 560, y: 260 } };

/** The ash urn: a lidded clay urn, its body in murk with an inked rim. */
const ASH_URN = '<img class="urn urn-art" src="./assets/hud/urn.webp" alt="" draggable="false" onerror="this.remove()">'
  + '<svg class="urn" viewBox="0 0 64 72" aria-hidden="true">'
  + '<path class="u-body" d="M20 14 H44 L46 22 C58 30 58 56 46 64 H18 C6 56 6 30 18 22 Z"/>'
  + '<path class="u-lid" d="M18 8 H46 V14 H18 Z M28 2 H36 V8 H28 Z"/>'
  + '<path class="u-band" d="M12 38 H52"/>'
  + '</svg>';

// The bridge to the lit sea under the interface. It puts one full-stage canvas beneath every screen and loads
// the 3D stage (game/src/stage/stageApi.js) into it behind a guard: with ?stage=off, a missing stage, a failed
// start or a lost WebGL context the game keeps the flat 2D backdrop and its paper figures, through a stub that
// answers the same contract. It also turns the engine's combat events into the stage's animations.

import { getEnemyDef } from '../data/enemyRoster.js';
import { livingEnemies } from '../combat/combatState.js';

/** Create the bridge for the app: the canvas, the flat stub, and (unless switched off) the sea loading behind it. */
export function createStageBridge(app) {
  const canvas = document.createElement('canvas');
  canvas.className = 'sea-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  app.stage.prepend(canvas);
  const flat = createFlatStage();
  const bridge = {
    canvas, flat, sea: null, active: flat, mode: 'flat', listeners: [],
    current: { camera: 'title', act: 1, tide: 'high', lantern: 1, actors: { keeper: { id: 'keeper', hp: 1, maxHp: 1 }, foes: [] } },
  };
  bridge.anchorOf = (id, part) => bridge.active.anchorOf(id, part);
  bridge.onModeChange = (listener) => bridge.listeners.push(listener);
  bridge.setScreen = (kind, run) => setScreen(bridge, kind, run);
  bridge.setCamera = (mode) => send(bridge, 'camera', mode);
  bridge.enterCombat = (state) => enterCombat(bridge, state);
  bridge.setLantern = (fraction) => send(bridge, 'lantern', Math.max(0, Math.min(1, fraction)));
  bridge.combatEvent = (event, state) => combatEvent(bridge, event, state);
  bridge.renderProp = (cardId, width, height) => bridge.active.renderProp(cardId, width, height);
  if (app.params.get('stage') !== 'off') loadSea(bridge, app);
  return bridge;
}

/** Load the real stage; switch to it after its first full frame, or stay flat if anything goes wrong. */
async function loadSea(bridge, app) {
  let sea = null;
  try {
    const api = await import('../stage/stageApi.js');
    const quality = app.params.get('quality') ?? 'auto';
    sea = api.createStage(bridge.canvas, { act: bridge.current.act, seed: app.run?.seed ?? 'title', quality, reducedMotion: Boolean(app.settings.reducedMotion) });
    bridge.sea = sea;
    replay(bridge, sea);
    await Promise.race([sea.ready, new Promise((resolve, reject) => setTimeout(() => reject(new Error('stage took too long')), READY_TIMEOUT))]);
  } catch (error) {
    fallBack(bridge, sea, error);
    return;
  }
  if (bridge.sea !== sea) return;
  bridge.canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    fallBack(bridge, sea, new Error('WebGL context lost'));
  }, { once: true });
  replay(bridge, sea);
  bridge.active = sea;
  bridge.mode = 'sea';
  app.stage.classList.add('has-sea');
  for (const listener of bridge.listeners) listener('sea');
}

/** Drop the sea and go back to the flat backdrop for the rest of the session. */
function fallBack(bridge, sea, error) {
  try { sea?.dispose(); } catch { /* the stage is already gone */ }
  bridge.sea = null;
  const wasSea = bridge.mode === 'sea';
  bridge.active = bridge.flat;
  bridge.mode = 'flat';
  bridge.canvas.closest('#stage')?.classList.remove('has-sea');
  bridge.canvas.remove();
  if (wasSea) for (const listener of bridge.listeners) listener('flat');
  if (error && !String(error.message).includes('Failed to fetch dynamically imported module')) console.warn(`Tidelamp: the sea stage is off (${error.message}); the flat backdrop stands in.`);
}

/** Bring a stage up to date with everything the interface has told the bridge so far. */
function replay(bridge, stage) {
  const { camera, act, tide, lantern, actors } = bridge.current;
  safely(() => stage.setAct(act));
  safely(() => stage.setTide(tide, false));
  safely(() => stage.setLantern(lantern));
  safely(() => stage.setActors(actors));
  safely(() => stage.setCamera(camera));
}

/** Record a setting and pass it to both stages. */
function send(bridge, what, value, animate = false) {
  bridge.current[what] = value;
  for (const stage of stagesOf(bridge)) {
    if (what === 'camera') safely(() => stage.setCamera(value));
    else if (what === 'act') safely(() => stage.setAct(value));
    else if (what === 'tide') safely(() => stage.setTide(value, animate));
    else if (what === 'lantern') safely(() => stage.setLantern(value));
    else if (what === 'actors') safely(() => stage.setActors(value));
  }
}

/** Camera and palette for the screen the run is on. */
function setScreen(bridge, kind, run) {
  if (run) send(bridge, 'act', run.act ?? 1);
  if (kind !== 'combat') send(bridge, 'lantern', 1);
  send(bridge, 'camera', SCREEN_CAMERAS[kind] ?? (kind === 'summary' ? (run?.phase === 'victory' ? 'summaryWin' : 'summaryLoss') : 'reward'));
}

/** A fight's opening state, without spawn animations (a fight resumed from a save). */
function enterCombat(bridge, state) {
  send(bridge, 'tide', state.tide);
  send(bridge, 'lantern', state.energy / Math.max(1, state.maxEnergy));
  send(bridge, 'actors', actorsOf(state));
}

/** Turn one engine event into stage calls; returns the stage's promise for animations that have an impact. */
function combatEvent(bridge, event, state) {
  const play = (name, payload = {}) => {
    let result = null;
    for (const stage of stagesOf(bridge)) {
      const promise = safely(() => stage.play(name, payload));
      if (stage === bridge.active) result = promise;
    }
    return result;
  };
  switch (event.type) {
    case 'combatStart':
      enterCombat(bridge, state);
      for (const uid of event.enemies) play('spawn', { id: uid });
      return null;
    case 'summon':
      send(bridge, 'actors', actorsOf(state));
      return play('spawn', { id: event.uid });
    case 'phaseTwo':
      send(bridge, 'actors', actorsOf(state));
      return null;
    case 'enemyAct': return play('attack', { id: event.uid, target: 'keeper' });
    case 'hit': {
      const id = actorId(event.target);
      const after = event.frame ? (id === 'keeper' ? event.frame.player : event.frame.enemies.find((enemy) => enemy.uid === id)) : null;
      return play('hit', { id, amount: event.lost, lethal: Boolean(after && after.hp <= 0) });
    }
    case 'hpLoss': return event.amount > 0 ? play('hit', { id: actorId(event.target), amount: event.amount, lethal: false }) : null;
    case 'guard': return play('guard', { id: actorId(event.target), amount: event.amount });
    case 'status': return play('status', { id: actorId(event.target), status: event.status, amount: event.amount });
    case 'death': return play('death', { id: event.uid });
    case 'tide':
      send(bridge, 'tide', event.tide, true);
      return play('tideFlip', { tide: event.tide });
    case 'play': {
      const card = state.cards[event.uid];
      return play('cardPlayed', { cardId: card?.id ?? null, target: event.target ? actorId(event.target) : null });
    }
    case 'victory': return play('victory');
    case 'defeat': return play('defeat');
    default: return null;
  }
}

/** The actors as the contract lists them: the keeper and every living foe, left to right. */
export function actorsOf(state) {
  const foes = livingEnemies(state).map((enemy, row) => {
    const def = getEnemyDef(enemy.id);
    return {
      id: enemy.uid, kind: enemy.id, sizeClass: sizeClassOf(def), row, traits: [...(enemy.traits ?? [])],
      hp: enemy.hp, maxHp: enemy.maxHp, phase: enemy.phase ?? 1,
    };
  });
  return { keeper: { id: 'keeper', hp: state.player.hp, maxHp: state.player.maxHp }, foes };
}

/** How big a foe stands: bosses fill a third of the frame, elites loom, heavy regulars stand taller than small fry. */
export function sizeClassOf(def) {
  if (def.tier === 'boss') return 'boss';
  if (def.tier === 'elite') return 'large';
  return def.hp >= 30 || (Array.isArray(def.hp) && def.hp[0] >= 30) ? 'medium' : 'small';
}

/** The stand-in stage for the flat backdrop: the same contract, with anchors from the fixed paper layout. */
export function createFlatStage() {
  let actors = { keeper: { id: 'keeper' }, foes: [] };
  return {
    ready: Promise.resolve(),
    setQuality() {},
    setCamera() {},
    setAct() {},
    setTide() {},
    setLantern() {},
    setActors(next) { actors = next; },
    play() { return Promise.resolve(); },
    anchorOf(id, part) { return flatAnchor(actors, id, part); },
    renderProp() { return null; },
    dispose() {},
  };
}

/** Where an actor stands on the flat table, in stage pixels: the keeper's boat left, foes spread to the right. */
export function flatAnchor(actors, id, part = 'center') {
  let x;
  let feet;
  let height;
  if (id === 'keeper') {
    x = KEEPER_SPOT.x;
    feet = KEEPER_SPOT.feet;
    height = KEEPER_SPOT.height;
  } else {
    const foes = actors.foes;
    const index = foes.findIndex((foe) => foe.id === id);
    if (index < 0) return { x: 0, y: 0, visible: false };
    const spacing = foes.length > 3 ? FOE_SPACING - 24 * (foes.length - 3) : FOE_SPACING;
    x = FOE_CENTRE_X + (index - (foes.length - 1) / 2) * spacing;
    feet = FOE_FEET_Y;
    height = FIGURE_HEIGHTS[foes[index].sizeClass] ?? FIGURE_HEIGHTS.medium;
  }
  const y = part === 'head' ? feet - height : part === 'feet' ? feet : feet - height / 2;
  return { x, y, visible: true };
}

function actorId(ref) {
  return ref === 'player' ? 'keeper' : ref;
}

function stagesOf(bridge) {
  return bridge.sea && bridge.sea !== bridge.flat ? [bridge.flat, bridge.sea] : [bridge.flat];
}

function safely(call) {
  try {
    return call();
  } catch (error) {
    console.warn(`Tidelamp stage: ${error.message}`);
    return null;
  }
}

/** Camera mode for each screen kind; summaries pick win or loss from the run. */
const SCREEN_CAMERAS = { title: 'title', chart: 'chart', combat: 'combat', spoils: 'reward', rest: 'reward', market: 'reward', event: 'reward', act: 'reward' };

/** Milliseconds the sea may take to draw its first frame before the flat backdrop is kept. */
const READY_TIMEOUT = 12000;

/** The flat table's fixed spots, in stage pixels. */
const KEEPER_SPOT = { x: 168, feet: 400, height: 168 };
const FOE_CENTRE_X = 796;
const FOE_FEET_Y = 352;
const FOE_SPACING = 216;
const FIGURE_HEIGHTS = { small: 128, medium: 152, large: 176, boss: 216 };

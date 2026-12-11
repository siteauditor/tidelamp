// The app: owns the run, sends every action through the run engine, autosaves at room entry, and shows the
// screen the run is on (title, sea chart, combat, spoils, rest, market, unknown island, act plate, summary)
// with overlays for the deck, card picks, the chart, the ship's log, pause and settings. Combat events play
// back on the combat screen before the next screen opens.

import { createRun, dispatchRun } from '../run/runState.js';
import { isCheckpoint, loadRun, loadSettings, resetSave, saveRun, saveSettings } from '../core/saveRun.js';
import { mountMarket } from './marketScreen.js';
import { mountActPlate, mountIslandEvent } from './islandEventScreen.js';
import { createFxLayer, clearFx } from '../fx/damageNumbers.js';
import { createSoundBoard } from '../audio/synthEffects.js';
import { maybeOpenBossIntro } from './bossIntro.js';
import { mountCombatScreen } from './combatScreen.js';
import { mountSeaChart } from './seaChartView.js';
import { mountRest, mountSpoils, mountSummary, mountTitle } from './runScreens.js';
import { openDeckViewer } from './deckViewer.js';
import { installKeyboardControls } from './keyboardControls.js';
import { installTooltips } from './tooltips.js';
import { describeEvent } from './shipLog.js';

/** Start the game in the stage. `params` are the page's query parameters. */
export function startTidelamp(stage, params) {
  const settings = loadSettings();
  const app = {
    stage, params, settings, run: null, view: null, overlay: null, log: [],
    fx: createFxLayer(stage),
    sounds: createSoundBoard(settings),
  };
  applySettings(app);
  app.sound = (name) => app.sounds.play(name);
  app.unlockAudio = () => app.sounds.unlock();
  app.hasSave = () => loadRun() !== null;
  app.newRun = (seed = params.get('seed') ?? String(Date.now() % 1000000)) => {
    app.run = createRun(seed);
    app.log = [];
    saveRun(app.run);
    show(app);
  };
  app.continueRun = () => {
    app.run = loadRun();
    show(app);
  };
  app.showTitle = () => {
    app.run = null;
    show(app);
  };
  app.act = (action) => act(app, action);
  app.afterPlayback = () => {
    if (app.view?.kind === 'combat' && app.run.phase !== 'combat') {
      const delay = (app.run.phase === 'defeat' ? 900 : 600) * app.settings.speed;
      setTimeout(() => { if (app.view?.kind === 'combat') show(app); }, delay);
    }
  };
  app.command = (name) => command(app, name);
  app.confirm = (title, text, yesLabel, onYes) => confirmDialog(app, title, text, yesLabel, onYes);
  app.openPile = (pile) => openDeckViewer(app, { pile });
  app.openDeck = (options = {}) => openDeckViewer(app, options);
  stage.addEventListener('pointerdown', () => app.unlockAudio());
  installKeyboardControls(app);
  installTooltips(app);
  if (params.has('seed') && params.has('play')) app.newRun(params.get('seed'));
  else show(app);
  return app;
}

function act(app, action) {
  if (!app.run) return;
  app.view?.finish?.();
  const before = app.run.phase;
  const result = dispatchRun(app.run, action);
  app.run = result.run;
  if (isCheckpoint(result.events)) saveRun(app.run);
  for (const event of result.events) {
    const line = describeEvent(app.run, event);
    if (line) app.log.push(line);
  }
  app.log = app.log.slice(-40);
  if (app.run.phase === 'combat' || (before === 'combat' && app.view?.kind === 'combat')) {
    if (app.view?.kind !== 'combat') show(app);
    app.view.play(result.events);
    return;
  }
  if (app.run.phase !== before || RERENDERS.has(action.type)) show(app);
}

/** Actions that change what the current screen shows without changing the run's phase. */
const RERENDERS = new Set(['travel', 'restUpgrade', 'buyCard', 'buyKeepsake', 'buyRemoval', 'pickCard', 'cancelPick', 'eventChoice']);

/** Replace the current screen with the one the run is on. */
export function show(app) {
  app.overlay?.close?.();
  app.overlay = null;
  for (const element of app.stage.querySelectorAll('.screen, .veil, .deck-viewer, .ship-log')) element.remove();
  clearFx(app.fx);
  const run = app.run;
  let view;
  if (!run) view = { ...mountTitle(app), kind: 'title' };
  else if (run.phase === 'chart') view = { ...mountSeaChart(app), kind: 'chart' };
  else if (run.phase === 'combat') {
    view = mountCombatScreen(app);
    view.kind = 'combat';
  } else if (run.phase === 'reward') view = { ...mountSpoils(app), kind: 'spoils' };
  else if (run.phase === 'rest') view = { ...mountRest(app), kind: 'rest' };
  else if (run.phase === 'shop') view = { ...mountMarket(app), kind: 'market' };
  else if (run.phase === 'event') view = { ...mountIslandEvent(app), kind: 'event' };
  else if (run.phase === 'actEnd') view = { ...mountActPlate(app), kind: 'act' };
  else view = { ...mountSummary(app), kind: 'summary' };
  app.view = view;
  // Each act has its own quiet loop; the title hums act 1's, and the summary is left to its closing chord.
  app.sounds.setAct(!run ? 1 : view.kind === 'summary' ? 0 : run.act);
  if (run?.pick) openDeckViewer(app, { pick: run.pick.kind, source: run.pick.source });
  if (view.kind === 'combat') maybeOpenBossIntro(app);
  if (run?.phase === 'victory') app.sound('victory');
  if (run?.phase === 'defeat') app.sound('defeat');
}

function command(app, name) {
  if (name === 'deck' && app.run) openDeckViewer(app);
  else if (name === 'chart' && app.run) toggleChart(app);
  else if (name === 'log' && app.run) toggleLog(app);
  else if (name === 'fast') {
    app.settings.fast = !app.settings.fast;
    applySettings(app);
    saveSettings(app.settings);
  } else if (name === 'pause') openPause(app);
  else if (name === 'settings') openSettings(app);
}

function toggleChart(app) {
  if (app.view?.kind === 'chart') return;
  const chart = mountSeaChart(app, true);
  chart.root.classList.add('is-overlay');
  chart.root.style.zIndex = '68';
  app.overlay = {
    close: () => { chart.root.remove(); app.overlay = null; },
    onKey: (key) => { if (key === 'c' || key === 'C' || key === 'Escape') app.overlay.close(); return true; },
  };
}

function toggleLog(app) {
  const open = app.stage.querySelector('.ship-log');
  if (open) { open.remove(); return; }
  const panel = document.createElement('div');
  panel.className = 'ship-log paper inked';
  panel.innerHTML = `<span class="label">Ship's log</span><ol>${app.log.slice(-14).reverse().map((line) => `<li>${line}</li>`).join('') || '<li>Calm water. Nothing to record yet.</li>'}</ol>`;
  app.stage.appendChild(panel);
}

function dialog(app, html) {
  const veil = document.createElement('div');
  veil.className = 'veil';
  veil.innerHTML = `<div class="dialog paper inked">${html}</div>`;
  app.stage.appendChild(veil);
  const close = () => { veil.remove(); app.overlay = null; };
  return { veil, close };
}

function openPause(app) {
  if (app.overlay) { app.overlay.close(); return; }
  const { veil, close } = dialog(app, '<h2>Paused</h2><p>The boat drifts while you think.</p><div class="actions" style="flex-direction:column;align-items:flex-start">'
    + '<button class="tab accent" data-do="resume">Resume<span class="key">Esc</span></button>'
    + '<button class="tab" data-do="settings">Settings<span class="key">S</span></button>'
    + `<button class="tab danger" data-do="abandon"${app.run ? '' : ' disabled'}>Abandon run<span class="key">A</span></button></div>`);
  const run = (what) => {
    if (what === 'resume') close();
    if (what === 'settings') { close(); openSettings(app); }
    if (what === 'abandon' && app.run) { close(); confirmAbandon(app); }
  };
  veil.addEventListener('click', (event) => { const button = event.target.closest('[data-do]'); if (button && !button.disabled) run(button.dataset.do); });
  app.overlay = { close, onKey: (key) => { const map = { Escape: 'resume', s: 'settings', S: 'settings', a: 'abandon', A: 'abandon' }; if (map[key]) run(map[key]); return true; } };
}

function confirmAbandon(app) {
  confirmDialog(app, 'Abandon this run?', 'The lantern goes out and the run ends. This cannot be undone.', 'Abandon', () => app.act({ type: 'abandon' }));
}

/** Ask before a destructive step: Y does it, N or Esc keeps things as they are. */
function confirmDialog(app, title, text, yesLabel, onYes) {
  const { veil, close } = dialog(app, `<h2>${title}</h2><p>${text}</p>`
    + `<div class="actions"><button class="tab danger" data-do="yes">${yesLabel}<span class="key">Y</span></button><button class="tab" data-do="no">Keep rowing<span class="key">N</span></button></div>`);
  const decide = (yes) => { close(); if (yes) onYes(); };
  veil.addEventListener('click', (event) => { const button = event.target.closest('[data-do]'); if (button) decide(button.dataset.do === 'yes'); });
  app.overlay = { close, onKey: (key) => { if (key === 'y' || key === 'Y') decide(true); if (key === 'n' || key === 'N' || key === 'Escape') decide(false); return true; } };
}

function openSettings(app) {
  const s = app.settings;
  const { veil, close } = dialog(app, '<h2>Settings</h2><div class="settings-list">'
    + `<label for="set-master">Master volume</label><input id="set-master" type="range" min="0" max="1" step="0.1" value="${s.master}">`
    + `<label for="set-effects">Effects volume</label><input id="set-effects" type="range" min="0" max="1" step="0.1" value="${s.effects}">`
    + `<label for="set-music">Music volume</label><input id="set-music" type="range" min="0" max="1" step="0.1" value="${s.music}">`
    + `<span>Animation speed</span><button class="tab" data-do="fast">${s.fast ? 'Fast' : 'Normal'}<span class="key">F</span></button>`
    + `<span>Screen shake</span><button class="tab" data-do="shake">${s.shake ? 'On' : 'Off'}</button>`
    + `<span>Reduced motion</span><button class="tab" data-do="motion">${s.reducedMotion ? 'On' : 'Off'}</button>`
    + '<span>Fullscreen</span><button class="tab" data-do="fullscreen">Toggle</button>'
    + '<span>Saved data</span><button class="tab danger" data-do="reset">Reset save</button></div>'
    + '<div class="actions"><button class="tab accent" data-do="close">Done<span class="key">Esc</span></button></div>');
  const refresh = () => { close(); openSettings(app); };
  veil.addEventListener('input', (event) => {
    const key = event.target.id?.replace('set-', '');
    if (key) { s[key] = Number(event.target.value); saveSettings(s); app.sounds.refreshMusic(); }
  });
  veil.addEventListener('click', (event) => {
    const what = event.target.closest('[data-do]')?.dataset.do;
    if (what === 'fast') { s.fast = !s.fast; applySettings(app); saveSettings(s); refresh(); }
    if (what === 'shake') { s.shake = !s.shake; saveSettings(s); refresh(); }
    if (what === 'motion') { s.reducedMotion = !s.reducedMotion; applySettings(app); saveSettings(s); refresh(); }
    if (what === 'fullscreen') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); }
    if (what === 'reset') { resetSave(); close(); app.showTitle(); }
    if (what === 'close') close();
  });
  app.overlay = { close, onKey: (key) => { if (key === 'Escape') close(); if (key === 'f' || key === 'F') { s.fast = !s.fast; applySettings(app); saveSettings(s); refresh(); } return true; } };
}

/** Apply speed and motion settings to the page. */
export function applySettings(app) {
  const s = app.settings;
  s.speed = s.fast ? 0.5 : 1;
  document.documentElement.style.setProperty('--speed', String(s.speed));
  document.documentElement.classList.toggle('reduced-motion', Boolean(s.reducedMotion));
  app.fx.speed = s.speed;
}

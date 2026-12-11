// Tidelamp's entry: fit the 1280x800 stage to the window, print the paper grain and ink edges, wait for the
// bundled fonts, then open the game, or the component gallery with ?gallery. A global error handler shows
// the seed and offers to return to the chart from the last autosave, so the game never freezes silently.

import { startTidelamp } from './ui/screens.js';
import { installPrintedLook } from './fx/paperGrain.js';
import { renderComponentGallery, renderFigureSheet } from './ui/componentGallery.js';

const STAGE_WIDTH = 1280;
const STAGE_HEIGHT = 800;

/** Scale the stage to fit the window, letterboxed, between 1024x640 and 1920x1200. */
export function fitStage(stage) {
  const scale = Math.min(window.innerWidth / STAGE_WIDTH, window.innerHeight / STAGE_HEIGHT);
  const clamped = Math.min(1.5, Math.max(0.8, scale));
  stage.style.transformOrigin = '50% 50%';
  stage.style.transform = `translate(-50%, -50%) scale(${clamped})`;
}

/** Show a dialog for an unexpected error, with the seed and a way back to the chart. */
export function showCrashDialog(app, error) {
  if (!app || document.querySelector('.veil.crash')) return;
  const veil = document.createElement('div');
  veil.className = 'veil crash';
  const seed = app.run?.seedLabel ?? 'none';
  veil.innerHTML = `<div class="dialog paper inked"><h2>The lamp flickered</h2><p>Something went wrong (${String(error?.message ?? error).slice(0, 120)}). Seed ${seed}.</p>`
    + '<div class="actions"><button class="tab accent" data-do="chart">Return to chart</button><button class="tab" data-do="title">Title</button></div></div>';
  veil.addEventListener('click', (event) => {
    const what = event.target.closest('[data-do]')?.dataset.do;
    if (!what) return;
    veil.remove();
    if (what === 'chart' && app.hasSave()) app.continueRun();
    else app.showTitle();
  });
  app.stage.appendChild(veil);
}

async function boot() {
  const stage = document.getElementById('stage');
  fitStage(stage);
  window.addEventListener('resize', () => fitStage(stage));
  installPrintedLook(document);
  await document.fonts.ready;
  const params = new URLSearchParams(window.location.search);
  if (params.has('gallery')) {
    renderComponentGallery(stage);
    return;
  }
  if (params.has('figures')) {
    renderFigureSheet(stage);
    return;
  }
  const app = startTidelamp(stage, params);
  window.addEventListener('error', (event) => showCrashDialog(app, event.error ?? event.message));
  window.addEventListener('unhandledrejection', (event) => showCrashDialog(app, event.reason));
  window.tidelamp = app;
}

boot();

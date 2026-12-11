// The tide gauge (a tide-table slip: water level, the tide now, and what the round's end will bring) and the
// energy lantern (ENERGY n/max on an amber lantern plate). Markup builders plus in-place updaters.

import { forecastTide } from '../combat/tideCycle.js';
import { icon } from './inkIcons.js';

/** Markup for the gauge: `tide` now, `next` after the round, `lock` rounds the tide is held. */
export function tideGaugeMarkup(tide, next, lock = 0) {
  const forecast = lock > 0
    ? `${icon('anchor')}Held for ${lock} more round${lock === 1 ? '' : 's'}`
    : `${icon('forecast')}Turns ${next} at the end of the round`;
  return `<div class="tide-gauge paper inked ${tide}" data-tip="tide">`
    + `<div class="well"><div class="water"></div>${icon(tide === 'high' ? 'tideHigh' : 'tideLow')}</div>`
    + `<div><div class="now"><span class="display">${TIDE_WORD[tide]}</span><span class="label">${tide === 'high' ? 'Flow' : 'Ebb'} bonuses</span></div>`
    + `<div class="next">${forecast}</div></div></div>`;
}

/** The gauge for a combat state. */
export function tideGaugeFor(state) {
  return tideGaugeMarkup(state.tide, forecastTide(state), state.tideLock);
}

/** Markup for the energy lantern. */
export function energyLanternMarkup(energy, max) {
  return `<div class="energy-lantern inked${energy === 0 ? ' is-empty' : ''}" data-tip="energy">`
    + `${icon('lantern')}<span class="value">${energy}<small>/${max}</small></span><span class="label">Energy</span></div>`;
}

/** The gauge's heading for each tide. */
const TIDE_WORD = { high: 'High tide', low: 'Low tide' };

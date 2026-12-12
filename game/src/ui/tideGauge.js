// The tide tag (a small paper tag hung by the tide pole: the tide now, which bonuses are active, and what the
// round's end will bring) and the energy lantern (a drawn lantern holding the energy left; its glass glows with
// what remains and goes dark at nothing). Markup builders only: the combat screen redraws them per frame.

import { forecastTide } from '../combat/tideCycle.js';
import { icon } from './inkIcons.js';

/** Markup for the tag: `tide` now, `next` after the round, `lock` rounds the tide is held. */
export function tideGaugeMarkup(tide, next, lock = 0) {
  const forecast = lock > 0
    ? `${icon('anchor')}Held ${lock} more round${lock === 1 ? '' : 's'}`
    : `${icon('forecast')}${next === 'high' ? 'High' : 'Low'} next round`;
  return `<div class="tide-gauge tide-sign paper ${tide}" data-tip="tide">`
    + '<span class="eyelet"></span>'
    + `<div class="well"><div class="water"></div></div>`
    + `<div class="words"><span class="display">${TIDE_WORD[tide]}</span>`
    + `<span class="active">${tide === 'high' ? 'Flow' : 'Ebb'} active</span>`
    + `<span class="next">${forecast}</span></div></div>`;
}

/** The tag for a combat state. */
export function tideGaugeFor(state) {
  return tideGaugeMarkup(state.tide, forecastTide(state), state.tideLock);
}

/** Markup for the energy lantern: `energy` of `max` left. */
export function energyLanternMarkup(energy, max) {
  const fraction = max > 0 ? Math.max(0, Math.min(1, energy / max)) : 0;
  return `<div class="energy-lantern${energy === 0 ? ' is-empty' : ''}" data-tip="energy" style="--glow:${fraction.toFixed(2)}" aria-label="Energy ${energy} of ${max}">`
    + LANTERN_ART
    + LANTERN_SVG
    + '<span class="lantern-flame" aria-hidden="true"></span>'
    + `<span class="value">${energy}<small>/${max}</small></span><span class="label">Energy</span></div>`;
}

/** The tag's heading for each tide. */
const TIDE_WORD = { high: 'High tide', low: 'Low tide' };

/** The lantern, painted (game/assets/hud/lantern.webp), with its flame a flipbook over the glass. Should the
 *  picture fail to load it removes itself and the drawn lantern below shows instead. */
const LANTERN_ART = '<img class="lantern-art" src="./assets/hud/lantern.webp" alt="" draggable="false" onerror="this.remove()">';

/** The lantern, drawn: hanging ring, cap, a glass chamber between four bars, and a weighted base. */
const LANTERN_SVG = '<svg class="lantern-body" viewBox="0 0 120 168" aria-hidden="true">'
  + '<circle class="l-ring" cx="60" cy="12" r="8"/>'
  + '<path class="l-frame" d="M40 24 H80 L92 42 H28 Z"/>'
  + '<rect class="l-glass" x="30" y="42" width="60" height="88" rx="4"/>'
  + '<path class="l-shine" d="M38 50 V120"/>'
  + '<path class="l-bars" d="M30 42 V130 M90 42 V130 M30 42 H90 M30 130 H90"/>'
  + '<path class="l-frame" d="M24 130 H96 L90 146 H30 Z"/>'
  + '<path class="l-frame" d="M36 146 H84 V154 H36 Z"/>'
  + '</svg>';

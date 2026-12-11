// The top bar: the keeper's ledger (HP, brass, keepsake tokens), the route strip of rooms ahead to the boss
// with act and floor, and the tabs for deck, chart, log and pause with their keys.

import { getKeepsakeDef } from '../data/keepsakes.js';
import { ROOM_GLYPHS, icon } from './inkIcons.js';

const KEEPSAKE_GLYPHS = {
  tinLantern: 'lantern', tideTable: 'tideTable', saltCellar: 'saltCellar', emberBox: 'emberBox', corkFloat: 'cork',
};

/** The glyph a keepsake token is stamped with. */
export function keepsakeGlyph(id) {
  return KEEPSAKE_GLYPHS[id] ?? getKeepsakeDef(id).glyph ?? 'brass';
}

/** A keepsake token; `spent` greys a used once-per-run keepsake, `count` shows a counter. */
export function keepsakeTokenMarkup(id, spent = false, count = null) {
  const def = getKeepsakeDef(id);
  return `<span class="keepsake inked${spent ? ' is-spent' : ''}" data-tip="keepsake:${id}" aria-label="${def.name}">`
    + `${icon(keepsakeGlyph(id))}${count !== null ? `<span class="count">${count}</span>` : ''}</span>`;
}

/**
 * Markup for the top bar. `run` gives hp, maxHp, brass, keepsakes, usedOnce, act and floor; `route` the room
 * types from here to the boss (the first is where the keeper stands).
 */
export function topBarMarkup(run, route, options = {}) {
  const keepsakes = run.keepsakes.map((id) => keepsakeTokenMarkup(id, run.usedOnce?.includes(id), run.keepsakeCounters?.[id] ?? null)).join('');
  const stops = route.map((room, index) => {
    const here = index === 0 ? ' is-here' : '';
    const link = index > 0 ? '<span class="link"></span>' : '';
    return `${link}<span class="stop ${room}${here}" data-tip="room:${room}">${icon(ROOM_GLYPHS[room] ?? 'gaff')}</span>`;
  }).join('');
  const tabs = (options.tabs ?? ['deck', 'chart', 'log', 'pause']).map((tab) => TAB_MARKUP[tab](run)).join('');
  return '<div class="top-bar">'
    + `<div class="ledger paper inked"><span class="stat hp" data-tip="hp">${icon('heart')}<span>${run.hp}/${run.maxHp}</span></span>`
    + `<span class="stat brass" data-tip="brass">${icon('brass')}<span>${run.brass}</span></span>`
    + `<span class="keepsake-row">${keepsakes}</span></div>`
    + `<div class="route-strip"><span class="where label">Act ${run.act} · Floor ${run.floor}</span>${stops}</div>`
    + `<div class="top-tabs">${tabs}</div></div>`;
}

const TAB_MARKUP = {
  deck: (run) => `<button class="tab" data-action="deck" aria-label="Deck, ${run.deck.length} cards">${icon('deck')}${run.deck.length}<span class="key">D</span></button>`,
  chart: () => `<button class="tab" data-action="chart" aria-label="Sea chart">${icon('chart')}<span class="key">C</span></button>`,
  log: () => `<button class="tab" data-action="log" aria-label="Ship's log">${icon('log')}<span class="key">L</span></button>`,
  pause: () => `<button class="tab" data-action="pause" aria-label="Pause">${icon('pause')}<span class="key">Esc</span></button>`,
};

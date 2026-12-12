// The top bar, printed straight onto a dark scrim over the sea: the keeper's ledger (heart and HP, pearls,
// keepsake tokens) at the left; the act's name over a route strip of the rooms ahead to the boss in the middle
// (click it for the chart); three icon tabs for the deck, the ship's log and pause at the right.

import { getKeepsakeDef } from '../data/keepsakes.js';
import { ACT_NAMES } from '../data/enemyRoster.js';
import { ROOM_GLYPHS, icon } from './inkIcons.js';

/**
 * Markup for the top bar. `run` gives hp, maxHp, pearls, keepsakes, usedOnce, act and floor; `route` the room
 * types from here to the boss (the first is where the keeper stands).
 */
export function topBarMarkup(run, route, options = {}) {
  // Past six keepsakes the newest five stay out and the rest go in a pouch whose tooltip lists them.
  const pouched = run.keepsakes.length > KEEPSAKE_SLOTS ? run.keepsakes.slice(0, run.keepsakes.length - (KEEPSAKE_SLOTS - 1)) : [];
  const keepsakes = run.keepsakes.slice(pouched.length).map((id) => keepsakeTokenMarkup(id, run.usedOnce?.includes(id), run.keepsakeCounters?.[id] ?? null)).join('')
    + (pouched.length ? `<span class="keepsake pouch inked" data-tip="pouch" data-pouch="${pouched.join(' ')}" aria-label="${pouched.length} more keepsakes">+${pouched.length}</span>` : '');
  // A long route shows the next rooms and the boss, with a dotted gap for the stretch between.
  const shown = route.length > ROUTE_STOPS ? [...route.slice(0, ROUTE_STOPS - 1).map((room, index) => ({ room, index })), null, { room: route.at(-1), index: route.length - 1 }]
    : route.map((room, index) => ({ room, index }));
  const stops = shown.map((stop, position) => {
    if (!stop) return '<span class="link is-gap"></span>';
    const here = stop.index === 0 ? ' is-here' : '';
    const link = position > 0 && shown[position - 1] ? '<span class="link"></span>' : '';
    return `${link}<span class="stop ${stop.room}${here}" data-tip="room:${stop.room}">${icon(ROOM_GLYPHS[stop.room] ?? 'gaff')}</span>`;
  }).join('');
  const tabs = (options.tabs ?? ['deck', 'log', 'pause']).map((tab) => TAB_MARKUP[tab](run)).join('');
  const where = `Act ${run.act} · ${ACT_NAMES[run.act]}${run.floor > 0 ? ` · Floor ${run.floor}` : ''}`;
  return '<div class="top-bar">'
    + `<div class="ledger"><span class="stat hp" data-tip="hp">${icon('heart')}<span>${run.hp}/${run.maxHp}</span></span>`
    + `<span class="stat pearls" data-tip="pearls">${icon('pearls')}<span>${run.pearls}</span></span>`
    + `<span class="keepsake-row">${keepsakes}</span></div>`
    + `<button class="route-strip" data-action="chart" aria-label="${where}. Open the sea chart"><span class="where label">${where}</span><span class="stops">${stops}</span></button>`
    + `<div class="top-tabs">${tabs}</div></div>`;
}

/** A keepsake token; `spent` greys a used once-per-run keepsake, `count` shows a counter. */
export function keepsakeTokenMarkup(id, spent = false, count = null) {
  const def = getKeepsakeDef(id);
  return `<span class="keepsake inked${spent ? ' is-spent' : ''}" data-tip="keepsake:${id}" aria-label="${def.name}">`
    + `${icon(keepsakeGlyph(id))}${count !== null ? `<span class="count">${count}</span>` : ''}</span>`;
}

/** The token that stands for a keepsake on the bar now: its own, or the pouch it is in. */
export function keepsakeTokenIn(root, id) {
  return root.querySelector(`.keepsake[data-tip="keepsake:${id}"]`)
    ?? [...root.querySelectorAll('.keepsake.pouch')].find((pouch) => pouch.dataset.pouch.split(' ').includes(id)) ?? null;
}

/** The glyph a keepsake token is stamped with. */
export function keepsakeGlyph(id) {
  return getKeepsakeDef(id).glyph;
}

/** Keepsake tokens that fit side by side; past this the oldest go in the pouch. */
const KEEPSAKE_SLOTS = 6;
/** Route stops the strip shows before it skips to the boss. */
const ROUTE_STOPS = 5;

/** The icon tabs at the right of the bar; the chart opens from the route strip. */
const TAB_MARKUP = {
  deck: (run) => `<button class="tab icon-tab" data-action="deck" data-tip="tab:deck" aria-label="Deck, ${run.deck.length} cards">${icon('deck')}<span class="badge">${run.deck.length}</span></button>`,
  chart: () => `<button class="tab icon-tab" data-action="chart" data-tip="tab:chart" aria-label="Sea chart">${icon('chart')}</button>`,
  log: () => `<button class="tab icon-tab" data-action="log" data-tip="tab:log" aria-label="Ship's log">${icon('log')}</button>`,
  pause: () => `<button class="tab icon-tab" data-action="pause" data-tip="tab:pause" aria-label="Pause">${icon('pause')}</button>`,
};

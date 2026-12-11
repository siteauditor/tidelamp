// The top bar: the keeper's ledger (HP, pearls, keepsake tokens), the route strip of rooms ahead to the boss
// with act and floor, and the tabs for deck, chart, log and pause with their keys.

import { getKeepsakeDef } from '../data/keepsakes.js';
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
  const tabs = (options.tabs ?? ['deck', 'chart', 'log', 'pause']).map((tab) => TAB_MARKUP[tab](run)).join('');
  return '<div class="top-bar">'
    + `<div class="ledger paper inked"><span class="stat hp" data-tip="hp">${icon('heart')}<span>${run.hp}/${run.maxHp}</span></span>`
    + `<span class="stat pearls" data-tip="pearls">${icon('pearls')}<span>${run.pearls}</span></span>`
    + `<span class="keepsake-row">${keepsakes}</span></div>`
    + `<div class="route-strip"><span class="where label">Act ${run.act} · ${run.floor > 0 ? `Floor ${run.floor}` : 'The harbour'}</span>${stops}</div>`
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

const TAB_MARKUP = {
  deck: (run) => `<button class="tab" data-action="deck" aria-label="Deck, ${run.deck.length} cards">${icon('deck')}${run.deck.length}<span class="key">D</span></button>`,
  chart: () => `<button class="tab" data-action="chart" aria-label="Sea chart">${icon('chart')}<span class="key">C</span></button>`,
  log: () => `<button class="tab" data-action="log" aria-label="Ship's log">${icon('log')}<span class="key">L</span></button>`,
  pause: () => `<button class="tab" data-action="pause" aria-label="Pause">${icon('pause')}<span class="key">Esc</span></button>`,
};

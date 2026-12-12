// The card face: builds and updates a card element from its definition and the live numbers the engine
// computes (raised numbers teal, lowered coral), with bold keywords, Flow and Ebb lines dimmed when their
// tide is out, a stamped rarity mark, and a two-colour linocut art window drawn from the card's art key.

import { ARCHETYPES, CARD_TYPES } from '../data/cardLibrary.js';
import { KEYWORDS } from '../data/statusRules.js';
import { icon } from './inkIcons.js';
import { seedFromText } from '../core/seededRandom.js';

/** Create a card element for a definition. `options`: numbers, tides ({ high, low } active), cost, uid. */
export function createCardElement(def, options = {}) {
  const element = document.createElement('div');
  element.className = 'card inked';
  if (options.uid) element.dataset.uid = options.uid;
  element.dataset.cardId = def.id;
  element.innerHTML = `<div class="cost"></div><div class="name"></div><div class="art">${cardArtMarkup(def)}</div>`
    + '<div class="type-line"><span class="label"></span><span class="rarity-slot"></span></div><div class="rules"></div>';
  paintBakedArt(element.querySelector('.art'), def.id);
  updateCardElement(element, def, options);
  return element;
}

/**
 * Rendered card art: the ids with a picture in game/assets/cards/<id>.webp (that folder's manifest), and the
 * stage's renderer of a card's prop for when a picture fails to load. Set once at start, then laid into the
 * cards already on `root`; until then, and under a picture while it loads, every card shows its drawn linocut.
 */
export function setBakedArt(ids, renderProp = null, root = null) {
  bakedArt = new Set(ids);
  propRenderer = renderProp;
  for (const card of root?.querySelectorAll('.card[data-card-id]') ?? []) {
    const artWindow = card.querySelector('.art');
    if (artWindow && !artWindow.querySelector('.baked')) paintBakedArt(artWindow, card.dataset.cardId);
  }
}

let bakedArt = new Set();
let propRenderer = null;

/** Lay the baked picture (or, failing that, the stage's rendered prop) over the linocut in an art window. */
function paintBakedArt(artWindow, id) {
  if (!bakedArt.has(id)) return;
  const picture = document.createElement('img');
  picture.alt = '';
  picture.decoding = 'async';
  picture.className = 'baked';
  picture.addEventListener('error', () => {
    picture.remove();
    const canvas = propRenderer?.(id, ART_WIDTH, ART_HEIGHT);
    if (canvas) {
      canvas.className = 'baked';
      artWindow.appendChild(canvas);
    }
  }, { once: true });
  picture.src = `./assets/cards/${id}.webp`;
  artWindow.appendChild(picture);
}

/** The art window's size in stage pixels. */
const ART_WIDTH = 176;
const ART_HEIGHT = 100;

/** Refresh a card element's text, numbers, cost and type classes for the current state. */
export function updateCardElement(element, def, options = {}) {
  element.classList.remove('attack', 'skill', 'power', 'junk');
  element.classList.add(def.type);
  element.classList.toggle('upgraded', Boolean(def.upgraded));
  const costElement = element.querySelector('.cost');
  const cost = options.cost === undefined ? def.cost : options.cost;
  costElement.textContent = cost === null || def.unplayable ? '' : String(cost);
  costElement.classList.toggle('none', cost === null || Boolean(def.unplayable));
  costElement.classList.toggle('down', typeof cost === 'number' && typeof def.cost === 'number' && cost < def.cost);
  if (def.unplayable) costElement.innerHTML = icon('drop');
  const nameElement = element.querySelector('.name');
  nameElement.textContent = def.name.replace(/\+$/, '');
  nameElement.classList.toggle('is-long', def.name.length > LONG_NAME);
  const typeText = def.type === 'junk' ? CARD_TYPES.junk : `${CARD_TYPES[def.type]} · ${ARCHETYPES[def.arche] ?? ''}`;
  element.querySelector('.type-line .label').textContent = typeText;
  const mark = RARITY_MARKS[def.rarity];
  element.querySelector('.rarity-slot').innerHTML = mark
    ? `<svg class="rarity ${def.rarity}" viewBox="0 0 16 16" aria-label="${def.rarity}"><path fill-rule="evenodd" d="${mark}"/></svg>` : '';
  element.querySelector('.rules').innerHTML = rulesMarkup(def, options.numbers, options.tides);
  element.setAttribute('aria-label', `${def.name}, cost ${cost ?? 'none'}, ${typeText}. ${plainRules(def, options.numbers)}`);
}

/** The rules text as markup: live numbers coloured against printed ones, keywords bold, tide lines tagged. */
export function rulesMarkup(def, numbers = null, tides = { high: true, low: true }) {
  const lines = def.text.split('\n');
  return lines.map((line) => {
    let html = escapeText(line).replace(/\{([nhpte])(\d)\}/g, (match, kind, index) => numberMarkup(def, numbers, `${kind}${index}`));
    const tideMatch = html.match(/^(Flow|Ebb):\s*/);
    let tag = '';
    if (tideMatch) {
      const active = tideMatch[1] === 'Flow' ? tides.high : tides.low;
      tag = `<b class="tide-tag${active ? '' : ' off'}">${tideMatch[1]}:</b> `;
      html = html.slice(tideMatch[0].length);
      html = `<span>${html.replace(KEYWORD_PATTERN, '<b>$1</b>')}</span>`;
      return `<p>${tag}${html}</p>`;
    }
    return `<p>${html.replace(KEYWORD_PATTERN, '<b>$1</b>')}</p>`;
  }).join('');
}

function numberMarkup(def, numbers, key) {
  const printed = printedNumber(def, key);
  const value = numbers?.shown?.[key] ?? printed;
  const base = numbers?.base?.[key] ?? printed;
  if (value === undefined) return '?';
  if (typeof value !== 'number' || typeof base !== 'number' || value === base) return String(value);
  return `<span class="num ${value > base ? 'up' : 'down'}">${value}</span>`;
}

/** The number a card face prints with no modifiers. */
export function printedNumber(def, key) {
  const kind = key[0];
  const index = Number(key.slice(1));
  if (kind === 'n') return def.fx?.[index]?.n ?? 0;
  if (kind === 'h') return def.fx?.[index]?.hits === 'X' ? 'X' : def.fx?.[index]?.hits ?? 1;
  if (kind === 'p') return (Object.values(def.power ?? {}).find(Array.isArray) ?? [])[index]?.n ?? 0;
  if (kind === 't') return def.fx?.find((effect) => effect.then)?.then?.[index]?.n ?? 0;
  if (kind === 'e') return def.inHandAtTurnEnd?.[index]?.n ?? 0;
  return undefined;
}

/** Rules text as plain words, for screen readers and tooltips. */
export function plainRules(def, numbers = null) {
  return def.text.replace(/\{([nhpte])(\d)\}/g, (match, kind, index) => {
    const key = `${kind}${index}`;
    return String(numbers?.shown?.[key] ?? printedNumber(def, key));
  }).replace(/\n/g, ' ');
}

function escapeText(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * The art window: the card's type colour as the sky, an ink sea with cut-out wave lines, a moon or sun cut
 * from paper, and the subject printed twice, paper first and ink 3px off-register, as a two-block linocut.
 */
export function cardArtMarkup(def) {
  const subjectPath = artSubjectPath(def);
  const seed = seedFromText(def.id);
  const sea = 62 + (seed % 3) * 4;
  const moonX = seed % 2 === 0 ? 28 + (seed % 13) : 136 + (seed % 13);
  const waves = wavePath(sea, seed);
  const cuts = [0, 1, 2].map((row) => {
    const y = sea + 10 + row * 8;
    const shift = (seed >> (row + 2)) % 24;
    return `M${-8 + shift} ${y}h${30 + row * 6}v2h-${30 + row * 6}Z M${70 + shift} ${y + 3}h${44 - row * 6}v2h-${44 - row * 6}Z`;
  }).join(' ');
  return `<svg viewBox="0 0 176 96" aria-hidden="true">`
    + `<circle class="lift" cx="${moonX}" cy="22" r="11"/>`
    + `<path class="lift" transform="translate(55 3) scale(2.75)" fill-rule="evenodd" d="${subjectPath}"/>`
    + `<path class="ink" transform="translate(52 0) scale(2.75)" fill-rule="evenodd" d="${subjectPath}"/>`
    + `<path class="ink" d="${waves}"/>`
    + `<path class="lift" d="${cuts}" opacity="0.9"/>`
    + '</svg>';
}

function wavePath(top, seed) {
  let d = `M0 ${top}`;
  const crest = 6 + (seed % 3);
  for (let x = 0; x < 176; x += 22) {
    d += ` C${x + 6} ${top - crest} ${x + 14} ${top - crest} ${x + 22} ${top}`;
  }
  return `${d} V96 H0 Z`;
}

/** The card's art subject as a 24px glyph, for tokens that stand for the card (powers in play). */
export function cardGlyph(def) {
  return `<svg class="glyph" viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${artSubjectPath(def)}"/></svg>`;
}

function artSubjectPath(def) {
  const subject = ART_SUBJECTS[def.art] ?? 'drop';
  return ART_GLYPHS[subject] ?? iconPath(subject);
}

function iconPath(name) {
  const markup = icon(name);
  return markup.match(/ d="([^"]+)"/)[1];
}

/** Glyph each art key prints in the art window. */
const ART_SUBJECTS = {
  oar: 'oar', shell: 'shell', bell: 'bell', wave: 'swell', spiral: 'spiral', moon: 'tideLow', flare: 'flame',
  crown: 'crown', flame: 'flame', barnacle: 'barnacled', beacon: 'beacon', drop: 'drop', hook: 'gaff', lamp: 'lantern',
  net: 'net', pool: 'pool', pump: 'pump', steam: 'steam', storm: 'storm', whip: 'whip', spark: 'kindle',
  plank: 'plank', oil: 'flask', silt: 'silt', scar: 'scar', crest: 'swell', eddy: 'spiral', wall: 'wall', chest: 'treasure',
  jar: 'saltCellar', rust: 'rusted', marsh: 'marsh', anchor: 'anchor', lantern: 'lantern',
  pearl: 'pearls', kelp: 'marsh', stone: 'tideTable', hull: 'treasure', gull: 'feather',
};

/** Extra glyphs used only as card art subjects (24px grid, same family). */
const ART_GLYPHS = {
  net: 'M12 2L22 12L12 22L2 12Z M12 6.5L14 8.5L12 10.5L10 8.5Z M8.5 10L10.5 12L8.5 14L6.5 12Z M15.5 10L17.5 12L15.5 14L13.5 12Z M12 13.5L14 15.5L12 17.5L10 15.5Z',
  pump: 'M7 8H13V21H7Z M13 10H18V12.5H15V14H13Z M4 3L10 6.5L9.2 7.8L3.2 4.3Z M17 15.5C17.8 17 18.6 17.8 18.6 18.8C18.6 19.7 17.9 20.3 17 20.3C16.1 20.3 15.4 19.7 15.4 18.8C15.4 17.8 16.2 17 17 15.5Z M9 11H11V12.4H9Z',
  steam: 'M4 16a3 3 0 1 0 6 0a3 3 0 1 0-6 0Z M10.5 16a3 3 0 1 0 6 0a3 3 0 1 0-6 0Z M7.2 10.5a3 3 0 1 0 6 0a3 3 0 1 0-6 0Z M13.5 10a3 3 0 1 0 6 0a3 3 0 1 0-6 0Z M8 20.5H16V22.5H8Z',
  storm: 'M13 2L5 13H11L9 22L19 9H13L15 2Z',
  whip: 'M3 20C6 20 7 16 9 13C11 10 13 9 16 9C18.5 9 20 7.5 21 5L22.2 5.8C21 8.6 19 10.6 16 10.6C13.6 10.6 12.2 11.6 10.4 14.2C8.4 17.2 7 21.6 3 21.6Z M18 14C18.8 15.5 19.6 16.3 19.6 17.3C19.6 18.2 18.9 18.8 18 18.8C17.1 18.8 16.4 18.2 16.4 17.3C16.4 16.3 17.2 15.5 18 14Z',
  spiral: 'M12 3A9 9 0 1 1 3.4 14.6L5.6 14A6.8 6.8 0 1 0 12 5.2C9.2 5.2 7.4 7.3 7.4 9.6C7.4 11.5 8.8 12.8 10.6 12.8C11.9 12.8 12.8 12 12.8 10.8H14.8C14.8 13.2 12.9 15 10.6 15C7.7 15 5.2 12.7 5.2 9.6C5.2 6 8 3 12 3Z',
  crown: 'M3 18L2 7L7.5 11L12 4L16.5 11L22 7L21 18Z M3 19.5H21V21.5H3Z M11 13H13V15H11Z',
  pool: 'M2 16C2 12 6 10 12 10C18 10 22 12 22 16C22 19 18 21 12 21C6 21 2 19 2 16Z M5 15.5C5 13.8 8 12.6 12 12.6C16 12.6 19 13.8 19 15.5C19 17.2 16 18.4 12 18.4C8 18.4 5 17.2 5 15.5Z M12 13.6L12.6 15H14L12.9 15.8L13.3 17.2L12 16.4L10.7 17.2L11.1 15.8L10 15H11.4Z',
};

/** The stamped rarity marks (16px grid): a hollow square, a cut diamond, a star. */
/** Names longer than this set a size smaller to fit the header band. */
const LONG_NAME = 13;

const RARITY_MARKS = {
  common: 'M2 2H14V14H2Z M4.5 4.5V11.5H11.5V4.5Z',
  uncommon: 'M8 1L15 8L8 15L1 8Z M8 4.5L4.5 8H8Z',
  rare: 'M8 0.5L10 5.5L15.5 6L11.3 9.6L12.6 15L8 12.2L3.4 15L4.7 9.6L0.5 6L6 5.5Z',
};

/** Keywords to bold in rules text, longest first so "Hold the tide" wins over shorter matches. */
const KEYWORD_PATTERN = new RegExp(`\\b(${Object.keys(KEYWORDS).sort((a, b) => b.length - a.length).join('|')})\\b`, 'g');

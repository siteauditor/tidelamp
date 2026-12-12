// Tooltips: any element with data-tip gets a paper slip after 250ms with the keyword, status, intent,
// keepsake, room or pile explained in current numbers. Cards show the glossary of the keywords they use.

import { STATUS_RULES, TRAIT_RULES, KEYWORDS } from '../data/statusRules.js';
import { getKeepsakeDef } from '../data/keepsakes.js';
import { getCardDef } from '../data/cardLibrary.js';
import { previewIntent } from '../combat/enemyIntents.js';
import { forecastTide } from '../combat/tideCycle.js';
import { describeIntent } from './intentFlag.js';
import { stageCentre } from '../fx/damageNumbers.js';
import { rulesMarkup } from './cardView.js';

/** Start delegated tooltips on the stage. */
export function installTooltips(app) {
  let timer = null;
  let current = null;
  app.stage.addEventListener('pointerover', (event) => {
    const element = event.target.closest('[data-tip]');
    if (element === current) return;
    current = element;
    clearTimeout(timer);
    hideTip(app);
    if (!element) return;
    // While a card is raised and aiming, the other cards in hand keep their keyword slips to themselves.
    const handCard = element.closest('.hand .card');
    if (handCard && !handCard.classList.contains('is-selected') && app.stage.querySelector('.hand .card.is-selected')) return;
    timer = setTimeout(() => {
      const html = tipFor(app, element);
      if (html) showTip(app, element, html);
    }, DELAY);
  });
  app.stage.addEventListener('pointerleave', () => { clearTimeout(timer); current = null; hideTip(app); });
  app.stage.addEventListener('pointerdown', () => { clearTimeout(timer); hideTip(app); });
}

/** Show a tooltip beside an element; `duration` hides it again after that many ms. */
export function showTip(app, element, html, duration = 0) {
  let tip = app.stage.querySelector('.tooltip');
  if (!tip) {
    tip = document.createElement('div');
    tip.className = 'tooltip paper inked';
    app.stage.appendChild(tip);
  }
  tip.innerHTML = html;
  const box = element.getBoundingClientRect();
  const centre = stageCentre(app.stage, element);
  const scale = app.stage.getBoundingClientRect().width / 1280;
  const halfHeight = box.height / scale / 2;
  const above = centre.y - halfHeight > 200;
  tip.style.left = `${Math.min(1280 - 304, Math.max(16, centre.x - 144))}px`;
  tip.style.top = '0px';
  tip.classList.add('is-shown');
  const height = tip.offsetHeight;
  tip.style.top = `${above ? Math.max(16, centre.y - halfHeight - height - 12) : Math.min(800 - height - 16, centre.y + halfHeight + 12)}px`;
  if (duration) setTimeout(() => tip.classList.remove('is-shown'), duration);
}

/** Hide the tooltip. */
export function hideTip(app) {
  app.stage.querySelector('.tooltip')?.classList.remove('is-shown');
}

function slip(title, body) {
  return `<span class="label">${title}</span>${body.map((line) => `<p>${line}</p>`).join('')}`;
}

/** The tooltip markup for a data-tip element. */
export function tipFor(app, element) {
  const [kind, id, value] = element.dataset.tip.split(':');
  const run = app.run;
  const combat = run?.combat;
  if (kind === 'status') return slip(STATUS_RULES[id].name, [STATUS_RULES[id].describe(Number(value))]);
  if (kind === 'trait') return slip(TRAIT_RULES[id].name, [TRAIT_RULES[id].describe()]);
  if (kind === 'keepsake') {
    const def = getKeepsakeDef(id);
    return slip(def.name, [def.text]);
  }
  if (kind === 'power') {
    const def = getCardDef(id, value === '1');
    const copies = (combat?.powers ?? []).filter((power) => power.id === id && Boolean(power.up) === (value === '1')).length;
    return `<span class="label">${def.name} · power${copies > 1 ? ` ×${copies}` : ''}</span>${rulesMarkup(def)}`;
  }
  if (kind === 'pouch') {
    const ids = element.dataset.pouch.split(' ');
    return slip(`${ids.length} more keepsakes`, ids.map((pouched) => `<b>${getKeepsakeDef(pouched).name}</b>. ${getKeepsakeDef(pouched).text}`));
  }
  if (kind === 'room') return slip(ROOMS[id]?.[0] ?? id, [ROOMS[id]?.[1] ?? '']);
  if (kind === 'tab') return slip(TABS[id][0], [TABS[id][1]]);
  if (kind === 'intent' && combat) {
    const enemy = combat.enemies.find((candidate) => candidate.uid === element.closest('.enemy')?.dataset.uid);
    if (enemy?.intent) return slip(enemy.name, [describeIntent(previewIntent(combat, enemy))]);
  }
  if (kind === 'tide' && combat) {
    const next = forecastTide(combat);
    return slip(`${combat.tide === 'high' ? 'High' : 'Low'} tide`, [
      `<b>${combat.tide === 'high' ? 'Flow' : 'Ebb'}</b> bonuses on cards apply now.`,
      combat.tideLock > 0 ? `The tide is held for ${combat.tideLock} more round${combat.tideLock === 1 ? '' : 's'}.` : `It turns <b>${next}</b> when the round ends.`,
    ]);
  }
  if (kind === 'energy' && combat) return slip('Energy', [`${combat.energy} of ${combat.maxEnergy} left. Each card costs energy; the lantern refills at the start of your turn.`]);
  if (kind === 'hp') return slip('Hit points', [`${run.hp} of ${run.maxHp}. At 0 the lantern goes out and the run ends.`]);
  if (kind === 'pearls') return slip('Pearls', [`${run.pearls} pearls to spend at floating markets and on the way.`]);
  if (kind === 'pile' && combat) {
    const words = { draw: ['Deck', 'cards left to draw. Shuffled from the discard when empty.'], discard: ['Discard', 'cards played or discarded this combat.'], exhaust: ['Ash', 'cards burnt this combat. They return when it ends.'] };
    return slip(words[id][0], [`${combat.zones[id].length} ${words[id][1]}`, 'Click to look through them.']);
  }
  if (kind === 'blocked') return slip('Cannot play', [`${id}.`]);
  if (kind === 'card' && combat) {
    const card = combat.cards[id];
    if (!card) return null;
    const def = getCardDef(card.id, card.up);
    const used = Object.keys(KEYWORDS).filter((word) => new RegExp(`\\b${word}\\b`).test(def.text));
    if (used.length === 0) return null;
    return used.map((word) => slip(word, [KEYWORDS[word]])).join('');
  }
  return null;
}

/** Milliseconds the pointer rests on something before its tip shows. */
const DELAY = 250;

/** The top bar's icon tabs: what each opens, and its key. */
const TABS = {
  deck: ['Your deck', 'Every card you carry. Key D.'],
  chart: ['Sea chart', 'The act\'s islands and your route. Key C.'],
  log: ['Ship\'s log', 'What happened this fight, turn by turn. Key L.'],
  pause: ['Pause', 'Settings, controls, or abandon the run. Key Esc.'],
};

/** Each chart room's name and what waits there. */
const ROOMS = {
  fight: ['Skirmish', 'A fight with the Murk\'s creatures. Win a card, and pearls.'],
  elite: ['Elite', 'A dangerous foe. Better cards and a keepsake.'],
  rest: ['Rest site', 'Mend 30% of your HP, or trim the wick to upgrade a card.'],
  shop: ['Floating market', 'Buy cards and keepsakes with pearls, or pay to remove a card.'],
  event: ['Unknown waters', 'Something drifts in the fog. Choose what to do.'],
  treasure: ['Wreck', 'A sunken chest: a keepsake and some pearls.'],
  boss: ['The Murk\'s heart', 'The act\'s boss waits at the beacon rock.'],
};

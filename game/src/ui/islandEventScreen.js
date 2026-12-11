// The unknown islands and the crossing between acts. An event is a printed plate: a linocut of the place on
// the left, the story and two or three choices on the right, each saying exactly what it costs and gives.
// Choices the keeper cannot afford stay visible with the reason. After a choice the outcome is printed and
// the keeper sails on. The act plate marks the end of an act and the water ahead.

import { getEventDef } from '../data/events.js';
import { ACT_NAMES, ENCOUNTERS, getEnemyDef } from '../data/enemyRoster.js';
import { choiceBlocker } from '../run/eventRoom.js';
import { routeAhead } from '../run/seaChartGenerator.js';
import { ACT_HEAL_SHARE } from '../run/runState.js';
import { cardArtMarkup } from './cardView.js';
import { figureMarkup } from './enemyArt.js';
import { topBarMarkup } from './topBar.js';

/** Mount the event the run is on. */
export function mountIslandEvent(app) {
  const run = app.run;
  const def = getEventDef(run.event.id);
  const chosen = run.event.chosen;
  const root = document.createElement('div');
  root.className = 'screen event-screen';
  const choices = def.choices.map((choice, index) => {
    const blocker = choiceBlocker(run, choice);
    const state = chosen === null ? (blocker ? ' disabled' : '') : ' disabled';
    const picked = chosen === index ? ' is-picked' : '';
    return `<button class="event-choice paper inked${picked}" data-choice="${index}"${state}>`
      + `<span class="key">${index + 1}</span><span class="choice-text"><b>${choice.label}</b><span>${blocker && chosen === null ? `${blocker}. ` : ''}${choice.detail}</span></span></button>`;
  }).join('');
  root.innerHTML = topBarMarkup(run, routeAhead(run.chart, run.position), { tabs: ['deck', 'pause'] })
    + `<div class="event-plate paper inked"><div class="event-art">${cardArtMarkup({ id: def.id, art: def.art })}</div>`
    + `<span class="label">Unknown waters · ${def.title}</span></div>`
    + `<div class="event-story"><h2>${def.title}</h2><p class="event-text">${def.text}</p>`
    + `<div class="event-choices">${choices}</div>`
    + (chosen !== null ? `<p class="event-outcome">${run.event.outcome}</p>` : '')
    + '</div>'
    + (chosen !== null && !run.pick ? '<div class="footer"><button class="tab accent big" data-do="leave"><span>Sail on</span><span class="key">Enter</span></button></div>' : '');
  app.stage.appendChild(root);
  const choose = (index) => {
    if (app.run.event.chosen !== null) return;
    const choice = def.choices[index];
    if (!choice || choiceBlocker(app.run, choice)) { app.sound('deny'); return; }
    app.act({ type: 'eventChoice', index });
  };
  root.addEventListener('click', (event) => {
    const button = event.target.closest('[data-choice]');
    if (button && !button.disabled) choose(Number(button.dataset.choice));
    if (event.target.closest('[data-do="leave"]')) app.act({ type: 'leave' });
    const tab = event.target.closest('[data-action]');
    if (tab) app.command(tab.dataset.action);
  });
  return {
    root,
    onKey(key) {
      if (/^[1-3]$/.test(key)) { choose(Number(key) - 1); return true; }
      if (key === 'Enter' && app.run.event.chosen !== null) { app.act({ type: 'leave' }); return true; }
      return false;
    },
  };
}

/** The plate between acts: the boss behind, the next act's waters and boss ahead, and the mending on the way. */
export function mountActPlate(app) {
  const run = app.run;
  const next = run.act + 1;
  const bossId = ENCOUNTERS[next].boss[0][0];
  const heal = Math.min(run.maxHp - run.hp, Math.round(run.maxHp * ACT_HEAL_SHARE));
  const root = document.createElement('div');
  root.className = 'screen act-screen';
  root.innerHTML = `<div class="act-sheet paper inked"><span class="label">Act ${run.act} crossed</span>`
    + `<h2>${ACT_NAMES[run.act]} lie behind you</h2>`
    + `<p>The beacon rock of ${ACT_NAMES[run.act]} is lit. You row on through the night and mend ${heal} HP on the way.</p>`
    + `<div class="act-ahead"><div class="act-boss">${figureMarkup(bossId, 'coral')}</div>`
    + `<div><span class="label">Ahead: act ${next}</span><h3>${ACT_NAMES[next]}</h3><p>${getEnemyDef(bossId).name} waits at the far end.</p></div></div>`
    + '<div class="actions"><button class="tab accent big" data-do="next"><span>Row on</span><span class="key">Enter</span></button></div></div>';
  app.stage.appendChild(root);
  root.addEventListener('click', (event) => { if (event.target.closest('[data-do="next"]')) app.act({ type: 'nextAct' }); });
  return { root, onKey(key) { if (key === 'Enter' || key === ' ') { app.act({ type: 'nextAct' }); return true; } return false; } };
}

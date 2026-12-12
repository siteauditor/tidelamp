// The boss intro: before an act's last fight, a plate over the table with the boss cut out large, its name,
// what its traits do, that it rises again at half HP, and the one line of warning about how it fights.
// Shown once per boss fight; any click, Enter or Space turns to the fight.

import { ACT_NAMES, getEnemyDef } from '../data/enemyRoster.js';
import { TRAIT_RULES } from '../data/statusRules.js';
import { figureMarkup } from './enemyArt.js';

/** Open the intro over a freshly mounted boss fight, unless this fight has already shown it. */
export function maybeOpenBossIntro(app) {
  const run = app.run;
  if (run?.phase !== 'combat' || run.room?.type !== 'boss' || run.combat.turn !== 1) return;
  const key = `${run.seed}:${run.act}`;
  if (app.bossIntroShown === key) return;
  app.bossIntroShown = key;
  const boss = run.combat.enemies.find((enemy) => getEnemyDef(enemy.id).tier === 'boss');
  if (boss) openBossIntro(app, getEnemyDef(boss.id));
}

function openBossIntro(app, def) {
  const traits = def.traits.map((trait) => `<li><b>${TRAIT_RULES[trait].name}.</b> ${TRAIT_RULES[trait].describe()}</li>`);
  if (def.phase2) traits.push(`<li><b>Rises again.</b> At half HP it becomes ${def.phase2.name}.</li>`);
  const veil = document.createElement('div');
  veil.className = 'veil boss-intro';
  veil.innerHTML = `<div class="boss-figure">${figureMarkup(def.id, 'coral')}</div>`
    + '<div class="boss-words">'
    + `<span class="label">Act ${def.act} · ${ACT_NAMES[def.act]} · the last fight</span>`
    + `<h2>${def.name}</h2>`
    + `<p class="boss-hp">${def.hp[0]} HP</p>`
    + (traits.length ? `<ul class="boss-traits">${traits.join('')}</ul>` : '')
    + `<p class="boss-warning paper inked">${def.question}</p>`
    + '<button class="tab accent big" data-do="face"><span>Row in</span><span class="key">Enter</span></button>'
    + '</div>';
  app.stage.appendChild(veil);
  app.stage.classList.add('is-boss-intro');
  app.sound('tide');
  app.sea.setCamera('bossIntro');
  const close = () => { veil.remove(); app.overlay = null; app.stage.classList.remove('is-boss-intro'); app.sea.setCamera('combat'); };
  veil.addEventListener('click', close);
  app.overlay = { close, onKey: (key) => { if (key === 'Enter' || key === ' ' || key === 'Escape') close(); return true; } };
}

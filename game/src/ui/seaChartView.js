// The sea chart screen: an engraved chart sheet with rhumb lines from a compass rose, wave hatching, the
// routes between islands (open ones dashed, travelled ones inked solid), stamped island rings with their room
// glyph, the keeper's boat at the current island, a legend, and the boss drawn large at the far end.
// Mouse: click a lit island. Keyboard: arrows or Tab cycle the lit islands, Enter rows there, 1-4 pick one.

import { ACT_NAMES, getEnemyDef, ENCOUNTERS } from '../data/enemyRoster.js';
import { reachableNodes } from '../run/runState.js';
import { ROOM_GLYPHS, icon } from './inkIcons.js';
import { figureMarkup } from './enemyArt.js';
import { topBarMarkup } from './topBar.js';
import { routeAhead } from '../run/seaChartGenerator.js';

/** Mount the chart for the app's run. `readOnly` shows it as an overlay without travel. */
export function mountSeaChart(app, readOnly = false) {
  const run = app.run;
  const chart = run.chart;
  const open = readOnly ? [] : reachableNodes(run);
  const root = document.createElement('div');
  root.className = 'screen chart-screen';
  const nodes = Object.values(chart.nodes);
  const travelled = new Set();
  const path = [null, ...run.visited];
  for (let index = 1; index < path.length; index += 1) if (path[index - 1]) travelled.add(`${path[index - 1]}>${path[index]}`);
  const lines = [];
  for (const node of nodes) {
    for (const next of node.next) {
      const target = next === 'boss' ? { x: chart.boss.x - 24, y: chart.boss.y } : chart.nodes[next];
      const cls = travelled.has(`${node.id}>${next}`) ? 'is-travelled' : run.position === node.id && open.includes(next) ? 'is-open' : '';
      lines.push(`<path class="route ${cls}${next === 'boss' ? ' to-boss' : ''}" d="M${node.x} ${node.y} L${target.x} ${target.y}"/>`);
    }
  }
  const bossId = ENCOUNTERS[run.act]?.boss?.[0]?.[0] ?? 'bellDiver';
  const bossDef = getEnemyDef(bossId);
  const islands = nodes.map((node) => {
    const classes = ['island', node.room];
    if (open.includes(node.id)) classes.push('is-open');
    if (run.visited.includes(node.id)) classes.push('is-visited');
    if (run.position === node.id) classes.push('is-here');
    return `<button class="${classes.join(' ')}" style="left:${node.x}px;top:${node.y}px" data-node="${node.id}" data-tip="room:${node.room}" aria-label="${LEGEND_WORDS[node.room] ?? node.room}, row ${node.row + 1}"${open.includes(node.id) ? '' : ' tabindex="-1"'}>${icon(ROOM_GLYPHS[node.room])}</button>`;
  }).join('');
  const here = run.position && run.position !== 'boss' ? chart.nodes[run.position] : null;
  root.innerHTML = topBarMarkup(run, routeAhead(chart, run.position), { tabs: ['deck', 'pause'] })
    + '<div class="chart-sheet paper inked"></div>'
    + `<svg class="chart-lines" viewBox="0 0 1280 800" aria-hidden="true">${engraving()}${lines.join('')}</svg>`
    + `<div class="chart-title"><h2>Act ${run.act}: ${ACT_NAMES[run.act]}</h2><p>Row from the harbour to the beacon rock. ${run.position ? '' : 'Choose your first island.'}</p></div>`
    + islands
    + `<div class="chart-boss${open.includes('boss') ? ' is-open' : ''}" data-node="boss" data-tip="room:boss">${figureMarkup(bossId, 'coral')}<div class="name">${bossDef.name}</div><div class="label">Boss</div></div>`
    + (here ? `<div class="chart-keeper" style="left:${here.x}px;top:${here.y}px">${figureMarkup('keeper', 'amber')}</div>` : '')
    + `<div class="chart-legend">${LEGEND.map((room) => `<span>${icon(ROOM_GLYPHS[room])}${LEGEND_WORDS[room]}</span>`).join('')}</div>`
    + `<div class="chart-hint">${readOnly ? '<span class="key">C</span> close' : '<span class="key">←</span><span class="key">→</span> choose <span class="key">Enter</span> row there'}</div>`;
  app.stage.appendChild(root);
  let focus = -1;
  const focusables = () => [...root.querySelectorAll('.island.is-open, .chart-boss.is-open')];
  const setFocus = (index) => {
    const list = focusables();
    if (list.length === 0) return;
    focus = (index + list.length) % list.length;
    list.forEach((element, position) => element.classList.toggle('is-focus', position === focus));
  };
  root.addEventListener('click', (event) => {
    const target = event.target.closest('[data-node]');
    if (target && open.includes(target.dataset.node)) app.act({ type: 'travel', node: target.dataset.node });
    const tab = event.target.closest('[data-action]');
    if (tab) app.command(tab.dataset.action);
  });
  return {
    root,
    onKey(key) {
      if (readOnly) return false;
      const list = focusables();
      if (key === 'ArrowRight' || key === 'ArrowDown' || key === 'Tab') { setFocus(focus + 1); return true; }
      if (key === 'ArrowLeft' || key === 'ArrowUp') { setFocus(focus - 1); return true; }
      if (/^[1-4]$/.test(key) && list[Number(key) - 1]) { setFocus(Number(key) - 1); return true; }
      if ((key === 'Enter' || key === ' ') && list[focus]) { app.act({ type: 'travel', node: list[focus].dataset.node }); return true; }
      return false;
    },
  };
}

/** The engraving: rhumb lines from a compass rose, wave hatching, and two headlands either side of the beacon rock. */
function engraving() {
  const rose = { x: 132, y: 676 };
  const rhumbs = Array.from({ length: 16 }, (_, index) => {
    const angle = (index / 16) * Math.PI * 2;
    return `<line class="rhumb" x1="${rose.x}" y1="${rose.y}" x2="${rose.x + Math.cos(angle) * 1400}" y2="${rose.y + Math.sin(angle) * 1400}"/>`;
  }).join('');
  const hatch = [];
  for (let row = 0; row < 9; row += 1) {
    const y = 176 + row * 64;
    for (let column = 0; column < 7; column += 1) {
      const x = 260 + column * 132 + (row % 2) * 66;
      hatch.push(`<path class="hatch" d="M${x} ${y} q8 -6 16 0 t16 0"/>`);
    }
  }
  const star = 'M0 -44 L7 -7 L44 0 L7 7 L0 44 L-7 7 L-44 0 L-7 -7 Z';
  const small = 'M0 -26 L4 -4 L26 0 L4 4 L0 26 L-4 4 L-26 0 L-4 -4 Z';
  return `<g><clipPath id="sheet-clip"><rect x="28" y="84" width="1224" height="688"/></clipPath><g clip-path="url(#sheet-clip)">${rhumbs}${hatch.join('')}`
    + '<path class="coast" d="M1252 84 H1080 C1094 120 1130 132 1152 168 C1176 206 1216 214 1252 232 Z"/>'
    + '<path class="coast" d="M1252 600 C1210 610 1180 650 1150 700 C1136 724 1120 752 1112 772 H1252 Z"/>'
    + `<g transform="translate(${rose.x} ${rose.y}) rotate(22.5)"><path class="rose" d="${small}"/></g>`
    + `<g transform="translate(${rose.x} ${rose.y})"><path class="rose" d="${star}"/><circle class="rose-cut" r="6"/></g></g></g>`;
}

/** The legend's rooms, in order, and the word each goes by on the chart. */
const LEGEND = ['fight', 'elite', 'event', 'shop', 'rest', 'treasure'];
const LEGEND_WORDS = { fight: 'Skirmish', elite: 'Elite', event: 'Unknown', shop: 'Market', rest: 'Rest', treasure: 'Wreck' };

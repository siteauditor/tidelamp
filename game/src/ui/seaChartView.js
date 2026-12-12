// The sea chart screen: a parchment chart laid over the dimmed sea. Engraved on it: rhumb lines from a compass
// rose, wave hatching, depth soundings, headlands with shaded shallows, and an islet with depth contours under
// every island, each carrying a small landmark for its room type (a palm for a rest, a stall for a market, a
// wreck's mast, a whirlpool, a reef, a fang of rock for an elite). Routes: travelled ones inked solid, the ones
// open now dashed bold, the rest dotted. The keeper's boat marks where you are; the boss looms large on its own
// rock at the far end; a cartouche keys the chart.
// Mouse: click a lit island. Keyboard: arrows or Tab cycle the lit islands, Enter rows there, 1-4 pick one.

import { ACT_NAMES, getEnemyDef, ENCOUNTERS } from '../data/enemyRoster.js';
import { reachableNodes } from '../run/runState.js';
import { ROOM_GLYPHS, icon } from './inkIcons.js';
import { figureMarkup } from './enemyArt.js';
import { topBarMarkup } from './topBar.js';
import { routeAhead } from '../run/seaChartGenerator.js';
import { seedFromText } from '../core/seededRandom.js';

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
  // Travelled routes go on top of the others so the inked line reads unbroken.
  lines.sort((a, b) => Number(a.includes('is-travelled')) - Number(b.includes('is-travelled')));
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
  const hint = readOnly ? 'Press C or Esc to roll the chart up.' : 'Click a lit island, or choose with the arrow keys and Enter.';
  root.innerHTML = topBarMarkup(run, routeAhead(chart, run.position), { tabs: ['deck', 'pause'] })
    + '<div class="chart-sheet inked"></div>'
    + `<svg class="chart-lines" viewBox="0 0 1280 800" aria-hidden="true">${engraving(chart, run)}${lines.join('')}${landmarks(nodes)}</svg>`
    + `<div class="chart-title"><h2>Act ${run.act}: ${ACT_NAMES[run.act]}</h2><p>Row from the harbour to the beacon rock. ${run.position ? '' : 'Choose your first island.'}</p></div>`
    + islands
    + `<div class="chart-boss${open.includes('boss') ? ' is-open' : ''}" data-node="boss" data-tip="room:boss">${figureMarkup(bossId, 'coral')}<div class="name">${bossDef.name}</div><div class="label">Boss</div></div>`
    + (here ? `<div class="chart-keeper" style="left:${here.x}px;top:${here.y}px">${figureMarkup('keeper', 'amber')}</div>` : '')
    + '<div class="chart-legend"><div class="cartouche-title">Key to the chart</div><div class="entries">'
    + LEGEND.map((room) => `<span class="entry"><span class="medallion ${room}">${icon(ROOM_GLYPHS[room])}</span>${LEGEND_WORDS[room]}</span>`).join('')
    + '<span class="entry"><svg class="sample" viewBox="0 0 40 8"><path class="route is-travelled" d="M2 4H38"/></svg>Your wake</span>'
    + '<span class="entry"><svg class="sample" viewBox="0 0 40 8"><path class="route is-open" d="M2 4H38"/></svg>Open now</span>'
    + '<span class="entry"><svg class="sample" viewBox="0 0 40 8"><path class="route" d="M2 4H38"/></svg>Other routes</span>'
    + `</div></div><div class="chart-hint">${hint}</div>`;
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

/**
 * The engraving under the routes: rhumb lines from the compass rose, wave hatching kept off the islands, depth
 * soundings, two headlands with shaded shallows by the beacon rock, the harbour shore, an islet with contours
 * under every island, and the boss's rock.
 */
function engraving(chart, run) {
  const nodes = Object.values(chart.nodes);
  const rose = { x: 112, y: 716 };
  const rhumbs = Array.from({ length: 16 }, (_, index) => {
    const angle = (index / 16) * Math.PI * 2;
    return `<line class="rhumb${index % 4 === 0 ? ' major' : ''}" x1="${rose.x}" y1="${rose.y}" x2="${rose.x + Math.cos(angle) * 1400}" y2="${rose.y + Math.sin(angle) * 1400}"/>`;
  }).join('');
  const clear = (x, y, room) => nodes.every((node) => Math.hypot(node.x - x, node.y - y) > room) && Math.hypot(chart.boss.x + 56 - x, chart.boss.y - y) > 150;
  const hatch = [];
  for (let row = 0; row < 9; row += 1) {
    const y = 176 + row * 64;
    for (let column = 0; column < 8; column += 1) {
      const x = 230 + column * 120 + (row % 2) * 60;
      if (clear(x + 16, y, 64)) hatch.push(`<path class="hatch" d="M${x} ${y} q8 -6 16 0 t16 0"/>`);
    }
  }
  const seed = seedFromText(`${run.seed ?? 'chart'}:${run.act}`);
  const soundings = [];
  const placed = [];
  for (let index = 0; soundings.length < 14 && index < 80; index += 1) {
    const x = 210 + (((seed >>> (index % 20)) % 10007) * 37 + index * 211) % 860;
    const y = 200 + (((seed >>> ((index + 7) % 20)) % 10007) * 53 + index * 149) % 420;
    if (!clear(x, y, 58) || placed.some(([px, py]) => Math.hypot(px - x, py - y) < 72)) continue;
    placed.push([x, y]);
    soundings.push(`<text class="sounding" x="${x}" y="${y}">${4 + ((seed % 10007) + index * 7) % 29}</text>`);
  }
  const islets = nodes.map((node) => islet(node.x + 6, node.y - 4, 44, 34, (seedFromText(node.id) ^ seed) >>> 0)).join('');
  const bossRock = islet(chart.boss.x + 56, chart.boss.y + 34, 112, 60, (seed ^ 0x9e37) >>> 0, true);
  const star = 'M0 -44 L7 -7 L44 0 L7 7 L0 44 L-7 7 L-44 0 L-7 -7 Z';
  const small = 'M0 -26 L4 -4 L26 0 L4 4 L0 26 L-4 4 L-26 0 L-4 -4 Z';
  return `<defs><clipPath id="sheet-clip"><rect x="28" y="84" width="1224" height="688" rx="6"/></clipPath></defs><g clip-path="url(#sheet-clip)">${rhumbs}${hatch.join('')}`
    + coast('M1252 84 H1080 C1094 120 1130 132 1152 168 C1176 206 1216 214 1252 232 Z')
    + coast('M1252 600 C1210 610 1180 650 1150 700 C1136 724 1120 752 1112 772 H1252 Z')
    + coast('M28 196 C52 204 70 230 66 268 C62 300 84 322 80 356 C76 392 52 404 58 440 C64 476 88 500 76 540 C68 566 44 578 28 584 Z')
    + soundings.join('') + islets + bossRock
    + `<g class="rose-group" transform="translate(${rose.x} ${rose.y}) scale(0.74)"><circle class="rose-ring" r="56"/><circle class="rose-ring" r="50"/>`
    + `<g transform="rotate(22.5)"><path class="rose" d="${small}"/></g><path class="rose" d="${star}"/><circle class="rose-cut" r="6"/>`
    + '<text class="rose-n" x="0" y="-62">N</text></g></g>';
}

/** A headland: shaded shallows (two soft bands), then the land with an inked shore. */
function coast(d) {
  return `<path class="shallows wide" d="${d}"/><path class="shallows" d="${d}"/><path class="coast" d="${d}"/>`;
}

/** An islet: two depth contours, then a wobbly patch of land, all from one seed. */
function islet(cx, cy, rx, ry, seed, rocky = false) {
  return `<path class="contour outer" d="${blobPath(cx, cy, rx + 20, ry + 18, seed)}"/>`
    + `<path class="contour" d="${blobPath(cx, cy, rx + 10, ry + 9, seed)}"/>`
    + `<path class="land${rocky ? ' rocky' : ''}" d="${blobPath(cx, cy, rx, ry, seed)}"/>`;
}

/** A closed wobbly loop around (cx, cy), smoothed through the midpoints of twelve jittered spokes. */
function blobPath(cx, cy, rx, ry, seed) {
  const points = Array.from({ length: 12 }, (_, index) => {
    const angle = (index / 12) * Math.PI * 2;
    const wobble = 0.82 + ((((seed >>> 0) >>> (index % 24)) + index * 13) % 9) / 24;
    return [cx + Math.cos(angle) * rx * wobble, cy + Math.sin(angle) * ry * wobble];
  });
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const start = mid(points[11], points[0]);
  let d = `M${start[0].toFixed(1)} ${start[1].toFixed(1)}`;
  points.forEach((point, index) => {
    const end = mid(point, points[(index + 1) % 12]);
    d += ` Q${point[0].toFixed(1)} ${point[1].toFixed(1)} ${end[0].toFixed(1)} ${end[1].toFixed(1)}`;
  });
  return `${d}Z`;
}

/** A small landmark on each island's islet, drawn for its room type, up and right of the medallion. */
function landmarks(nodes) {
  return nodes.map((node) => {
    const art = LANDMARKS[node.room];
    return art ? `<g class="landmark ${node.room}" transform="translate(${node.x + 26} ${node.y - 34})">${art}</g>` : '';
  }).join('');
}

/** Landmark drawings in a 28px box, origin at the base. */
const LANDMARKS = {
  rest: '<path class="lm-ink" d="M2 4 C6 -6 8 -14 6 -24"/><path class="lm-fill" d="M6 -24 C0 -28 -8 -26 -10 -20 C-4 -24 2 -22 6 -24 Z M6 -24 C12 -30 20 -28 22 -22 C16 -26 10 -24 6 -24 Z M6 -24 C4 -32 10 -36 16 -34 C10 -32 8 -28 6 -24 Z"/>',
  shop: '<path class="lm-fill" d="M-6 4 V-10 L6 -20 L18 -10 V4 Z"/><path class="lm-ink" d="M6 -20 V-32 M6 -32 L14 -29 L6 -26 M2 4 V-4 H10 V4"/>',
  treasure: '<path class="lm-ink" d="M-2 4 L10 -28 M0 -14 L16 -8"/><path class="lm-fill" d="M9 -24 C16 -22 20 -16 18 -10 L4 -15 Z"/><path class="lm-ink" d="M-8 4 C-2 0 8 0 18 4"/>',
  elite: '<path class="lm-fill" d="M-8 4 L-2 -18 L2 -8 L8 -30 L14 -6 L18 -14 L22 4 Z"/>',
  event: '<path class="lm-ink" d="M8 -12 m-12 0 a12 7 0 1 0 24 0 a12 7 0 1 0 -24 0 M8 -12 m-7 0 a7 4 0 1 1 14 0 a7 4 0 1 1 -14 0 M8 -12 m-2 0 a2 1.4 0 1 0 4 0"/>',
  fight: '<path class="lm-ink" d="M-8 0 q4 -6 8 0 t8 0 t8 0 M-4 -8 q4 -6 8 0 t8 0"/><path class="lm-fill" d="M2 -14 L6 -22 L10 -14 Z"/>',
};

/** The legend's rooms, in order, and the word each goes by on the chart. */
const LEGEND = ['fight', 'elite', 'event', 'shop', 'rest', 'treasure'];
const LEGEND_WORDS = { fight: 'Skirmish', elite: 'Elite', event: 'Unknown', shop: 'Market', rest: 'Rest', treasure: 'Wreck' };

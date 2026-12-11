// The act's sea chart: 7 rows of up to 4 islands, then the boss. Four routes are rowed from the harbour,
// each step to the same lane or a neighbour, never crossing a route already drawn; the islands they touch
// become rooms by row rules (first row fights, middle row treasure, last row rest, elites and rests not in
// the first two rows, no two specials of a kind in a row along a route). All draws use the 'map' stream.

import { nextFloat, randomInt, weightedPick } from '../core/seededRandom.js';

export const CHART_ROWS = 7;
export const CHART_LANES = 4;
const ROUTES = 4;

/** Room weights for rows with no fixed type. */
const ROOM_WEIGHTS = [
  { type: 'fight', weight: 46 },
  { type: 'event', weight: 22 },
  { type: 'elite', weight: 12 },
  { type: 'shop', weight: 9 },
  { type: 'rest', weight: 11 },
];

/** Generate the chart for an act. Returns { nodes, edges, boss } with node ids `r{row}l{lane}`. */
export function generateSeaChart(rng, act, options = {}) {
  const allowed = new Set(options.roomTypes ?? ROOM_WEIGHTS.map((entry) => entry.type));
  const edges = [];
  const touched = new Set();
  const firstLanes = [];
  for (let route = 0; route < ROUTES; route += 1) {
    let lane = route < 2 ? pickFreshStart(rng, firstLanes) : randomInt(rng, 'map', CHART_LANES);
    firstLanes.push(lane);
    touched.add(nodeId(0, lane));
    for (let row = 0; row < CHART_ROWS - 1; row += 1) {
      const options2 = [lane - 1, lane, lane + 1].filter((next) => next >= 0 && next < CHART_LANES && !crosses(edges, row, lane, next));
      const next = options2.length > 0 ? options2[randomInt(rng, 'map', options2.length)] : lane;
      if (!edges.some((edge) => edge.row === row && edge.from === lane && edge.to === next)) edges.push({ row, from: lane, to: next });
      lane = next;
      touched.add(nodeId(row + 1, lane));
    }
  }
  const nodes = {};
  for (const id of [...touched].sort()) {
    const { row, lane } = parseNodeId(id);
    nodes[id] = {
      id, row, lane, room: null, next: [],
      x: 168 + row * 124 + Math.round((nextFloat(rng, 'map') - 0.5) * 24),
      y: 248 + lane * 112 + Math.round((nextFloat(rng, 'map') - 0.5) * 24),
    };
  }
  for (const edge of edges) nodes[nodeId(edge.row, edge.from)].next.push(nodeId(edge.row + 1, edge.to));
  for (const node of Object.values(nodes)) {
    node.next = [...new Set(node.next)].sort();
    if (node.row === CHART_ROWS - 1) node.next = ['boss'];
  }
  assignRooms(rng, nodes, allowed);
  const boss = { id: 'boss', row: CHART_ROWS, lane: 1.5, room: 'boss', next: [], x: 168 + CHART_ROWS * 124 + 24, y: 416 };
  return { act, nodes, boss, start: Object.values(nodes).filter((node) => node.row === 0).map((node) => node.id).sort() };
}

function pickFreshStart(rng, used) {
  const free = Array.from({ length: CHART_LANES }, (_, lane) => lane).filter((lane) => !used.includes(lane));
  return free[randomInt(rng, 'map', free.length)];
}

/** Whether a step from `from` to `to` after `row` would cross a step already drawn there. */
export function crosses(edges, row, from, to) {
  return edges.some((edge) => edge.row === row && ((edge.from < from && edge.to > to) || (edge.from > from && edge.to < to)));
}

/** The id of the island at a row and lane. */
export function nodeId(row, lane) {
  return `r${row}l${lane}`;
}

function parseNodeId(id) {
  const match = id.match(/^r(\d+)l(\d+)$/);
  return { row: Number(match[1]), lane: Number(match[2]) };
}

function assignRooms(rng, nodes, allowed) {
  const ordered = Object.values(nodes).sort((a, b) => a.row - b.row || a.lane - b.lane);
  const parents = {};
  for (const node of ordered) for (const child of node.next) (parents[child] ??= []).push(node);
  for (const node of ordered) {
    if (node.row === 0) node.room = 'fight';
    else if (node.row === CHART_ROWS - 1) node.room = 'rest';
    else if (node.row === Math.floor(CHART_ROWS / 2)) node.room = 'treasure';
    else {
      const parentRooms = new Set((parents[node.id] ?? []).map((parent) => parent.room));
      const entries = ROOM_WEIGHTS.filter((entry) => allowed.has(entry.type)
        && !(node.row < 2 && (entry.type === 'elite' || entry.type === 'rest'))
        && !(entry.type !== 'fight' && parentRooms.has(entry.type))
        && !(node.row === CHART_ROWS - 2 && entry.type === 'rest'));
      node.room = weightedPick(rng, 'map', entries)?.type ?? 'fight';
    }
  }
}

/** Islands the keeper may row to next: the first row from the harbour, else the current island's links. */
export function reachableFrom(chart, position) {
  if (position === null) return chart.start;
  if (position === 'boss') return [];
  return chart.nodes[position].next;
}

/** The room types along the best-known route from a position to the boss (shortest, leftmost first). */
export function routeAhead(chart, position) {
  const route = [];
  let current = position;
  if (current !== null) route.push(current === 'boss' ? 'boss' : chart.nodes[current].room);
  while (current !== 'boss') {
    const next = reachableFrom(chart, current);
    if (next.length === 0) break;
    current = next[0];
    route.push(current === 'boss' ? 'boss' : chart.nodes[current].room);
  }
  return route;
}

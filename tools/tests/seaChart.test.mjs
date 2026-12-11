// Map validity over 10,000 seeds (acts 1 to 3 in turn): every island reachable from the harbour and leading to
// the boss, steps only to the same or a neighbouring lane, no crossing routes, and the room rules met.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createStreams } from '../../game/src/core/seededRandom.js';
import { CHART_LANES, CHART_ROWS, generateSeaChart, nodeId, reachableFrom } from '../../game/src/run/seaChartGenerator.js';

const SPECIALS = new Set(['event', 'elite', 'shop', 'rest', 'treasure']);
const ROOMS = new Set(['fight', ...SPECIALS]);

/** Every way a chart breaks the rules, as messages (empty when valid). */
export function chartProblems(chart) {
  const problems = [];
  const nodes = Object.values(chart.nodes);
  if (chart.boss?.room !== 'boss') problems.push('no boss at the end');
  if (chart.start.length < 2) problems.push(`only ${chart.start.length} starting islands`);
  for (const id of chart.start) if (chart.nodes[id]?.row !== 0) problems.push(`start ${id} not in the first row`);

  const reached = new Set();
  const frontier = [...chart.start];
  while (frontier.length > 0) {
    const id = frontier.pop();
    if (reached.has(id) || id === 'boss') continue;
    reached.add(id);
    frontier.push(...reachableFrom(chart, id));
  }
  for (const node of nodes) if (!reached.has(node.id)) problems.push(`${node.id} unreachable`);

  const steps = [];
  for (const node of nodes) {
    if (node.id !== nodeId(node.row, node.lane) || node.lane < 0 || node.lane >= CHART_LANES) problems.push(`${node.id} misplaced`);
    if (!ROOMS.has(node.room)) problems.push(`${node.id} has room ${node.room}`);
    if (node.next.length === 0) problems.push(`${node.id} is a dead end`);
    if (node.row === CHART_ROWS - 1) {
      if (node.next.join() !== 'boss') problems.push(`${node.id} in the last row does not lead to the boss`);
      continue;
    }
    for (const nextId of node.next) {
      const next = chart.nodes[nextId];
      if (!next) problems.push(`${node.id} leads to missing ${nextId}`);
      else if (next.row !== node.row + 1 || Math.abs(next.lane - node.lane) > 1) problems.push(`${node.id} to ${nextId} skips`);
      else steps.push({ row: node.row, from: node.lane, to: next.lane });
    }
  }
  for (const a of steps) {
    for (const b of steps) {
      if (a.row === b.row && a.from < b.from && a.to > b.to) problems.push(`routes cross after row ${a.row}`);
    }
  }

  for (const node of nodes) {
    if (node.row === 0 && node.room !== 'fight') problems.push(`${node.id}: first row must be fights`);
    if (node.row === Math.floor(CHART_ROWS / 2) && node.room !== 'treasure') problems.push(`${node.id}: middle row must be treasure`);
    if (node.row === CHART_ROWS - 1 && node.room !== 'rest') problems.push(`${node.id}: last row must be rest`);
    if (node.row < 2 && (node.room === 'elite' || node.room === 'rest')) problems.push(`${node.id}: no ${node.room} in the first two rows`);
    if (node.row === CHART_ROWS - 2 && node.room === 'rest') problems.push(`${node.id}: no rest right before the last rest`);
    for (const nextId of node.next) {
      const next = chart.nodes[nextId];
      if (next && SPECIALS.has(node.room) && next.room === node.room && node.row !== CHART_ROWS - 1) problems.push(`${node.id} to ${nextId}: two ${node.room} in a row`);
    }
  }
  return problems;
}

test('map validity over 10,000 seeds: connected, constraints met, a boss at the end', () => {
  const rooms = {};
  for (let index = 0; index < 10000; index += 1) {
    const chart = generateSeaChart(createStreams(`chart-${index}`), 1 + (index % 3));
    const problems = chartProblems(chart);
    assert.deepEqual(problems, [], `seed chart-${index}`);
    for (const node of Object.values(chart.nodes)) rooms[node.room] = (rooms[node.room] ?? 0) + 1;
  }
  for (const room of ROOMS) assert.ok(rooms[room] > 1000, `${room} almost never appears (${rooms[room]})`);
});

test('the same seed draws the same chart', () => {
  const one = generateSeaChart(createStreams('same-chart'), 2);
  const two = generateSeaChart(createStreams('same-chart'), 2);
  assert.deepEqual(one, two);
});

test('a chart restricted to some room types uses only those (and the fixed rows)', () => {
  const chart = generateSeaChart(createStreams('restricted'), 1, { roomTypes: ['fight', 'rest'] });
  for (const node of Object.values(chart.nodes)) assert.ok(['fight', 'rest', 'treasure'].includes(node.room), node.room);
  assert.deepEqual(chartProblems(chart), []);
});

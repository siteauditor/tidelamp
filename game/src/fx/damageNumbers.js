// The one canvas overlay: damage and healing numbers printed like the rest of the table (paper figures with an
// ink rim over a spot-colour block 3px off-register), rising with a small overshoot over 700ms, plus the ink
// particles from fx/particles.js. Colours come from the design tokens.

import { spawnInkBurst, stepParticles, drawParticles } from './particles.js';

/** Create the overlay canvas inside the stage and start its frame loop. */
export function createFxLayer(stage) {
  const canvas = document.createElement('canvas');
  canvas.id = 'fx-canvas';
  canvas.width = 1280;
  canvas.height = 800;
  stage.appendChild(canvas);
  const context = canvas.getContext('2d');
  const tokens = getComputedStyle(document.documentElement);
  const colour = (name) => tokens.getPropertyValue(name).trim();
  const layer = { canvas, context, numbers: [], particles: [], speed: 1, running: false, colour, seed: 1 };
  layer.tick = (now) => frame(layer, now);
  return layer;
}

/** Print a number (or a short word) at a stage point. `kind`: damage, guard, heal, status, energy, blocked. */
export function popNumber(layer, x, y, text, kind = 'damage') {
  layer.numbers.push({ x, y, text: String(text), kind, born: performance.now(), size: kind === 'damage' ? 48 : 32 });
  if (kind === 'damage') layer.particles.push(...spawnInkBurst(x, y + 8, layer.colour('--ink'), layer.colour('--coral'), layer.seed++));
  start(layer);
}

/** Drop everything on the overlay (screen change). */
export function clearFx(layer) {
  layer.numbers.length = 0;
  layer.particles.length = 0;
  layer.context.clearRect(0, 0, 1280, 800);
}

function start(layer) {
  if (layer.running) return;
  layer.running = true;
  requestAnimationFrame(layer.tick);
}

function frame(layer, now) {
  const { context } = layer;
  context.clearRect(0, 0, 1280, 800);
  const life = NUMBER_LIFE * layer.speed;
  layer.numbers = layer.numbers.filter((number) => now - number.born < life);
  for (const number of layer.numbers) drawNumber(layer, number, (now - number.born) / life);
  layer.particles = stepParticles(layer.particles, 16 / layer.speed);
  drawParticles(context, layer.particles);
  if (layer.numbers.length > 0 || layer.particles.length > 0) requestAnimationFrame(layer.tick);
  else layer.running = false;
}

function drawNumber(layer, number, t) {
  const { context } = layer;
  const pop = t < 0.2 ? 0.6 + (t / 0.2) * 0.65 : t < 0.32 ? 1.25 - ((t - 0.2) / 0.12) * 0.25 : 1;
  const rise = 44 * (1 - (1 - t) * (1 - t));
  const alpha = t > 0.72 ? 1 - (t - 0.72) / 0.28 : 1;
  context.save();
  context.globalAlpha = alpha;
  context.translate(number.x, number.y - rise);
  context.scale(pop, pop);
  context.font = `700 ${number.size}px 'Barlow Semi Condensed'`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.lineJoin = 'round';
  context.fillStyle = layer.colour(KIND_SPOT[number.kind] ?? '--coral');
  context.fillText(number.text, 3, 3);
  context.lineWidth = 6;
  context.strokeStyle = layer.colour('--ink');
  context.strokeText(number.text, 0, 0);
  context.fillStyle = layer.colour('--paper');
  context.fillText(number.text, 0, 0);
  context.restore();
}

/** The centre of an element in stage pixels (the stage may be scaled to the window). */
export function stageCentre(stage, element, offsetY = 0) {
  const stageBox = stage.getBoundingClientRect();
  const box = element.getBoundingClientRect();
  const scale = stageBox.width / 1280;
  return { x: (box.left + box.width / 2 - stageBox.left) / scale, y: (box.top + box.height / 2 - stageBox.top) / scale + offsetY };
}

/** How long a number stays up (ms), and the spot colour token behind each kind. */
const NUMBER_LIFE = 700;
const KIND_SPOT = { damage: '--coral', guard: '--teal', heal: '--teal', status: '--murk', energy: '--amber', blocked: '--teal' };

// The one canvas overlay over the sea: damage and Guard numbers printed large (paper figures with a heavy ink
// outline over a spot-colour block 3px off-register), each at its own small tilt, popping with an overshoot and
// rising over 760ms; behind a hit, an ink splash and two slash arcs; the ink particles from fx/particles.js; and
// the trail of light a played card leaves on its way to the table. Colours come from the design tokens.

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
  const layer = { canvas, context, numbers: [], splashes: [], slashes: [], trails: [], particles: [], speed: 1, running: false, colour, seed: 1 };
  layer.tick = (now) => frame(layer, now);
  return layer;
}

/** Print a number (or a short word) at a stage point. `kind`: damage, guard, heal, status, energy, blocked. */
export function popNumber(layer, x, y, text, kind = 'damage') {
  const seed = layer.seed++;
  const tilt = (((seed * 7919) % 17) - 8) * (Math.PI / 180);
  const size = kind === 'damage' ? 64 : kind === 'guard' || kind === 'blocked' ? 48 : 40;
  layer.numbers.push({ x, y, text: String(text), kind, born: performance.now(), size, tilt });
  if (kind === 'damage') {
    layer.splashes.push({ x, y: y + 4, born: performance.now(), seed, spot: KIND_SPOT.damage });
    layer.particles.push(...spawnInkBurst(x, y + 8, layer.colour('--ink'), layer.colour('--coral'), seed));
  }
  if (kind === 'guard' || kind === 'blocked') layer.splashes.push({ x, y: y + 4, born: performance.now(), seed, spot: '--teal', small: true });
  start(layer);
}

/** Two slash arcs across a struck target, the second a beat behind and crossing the first. */
export function slashAt(layer, x, y) {
  const now = performance.now();
  layer.slashes.push({ x, y, born: now, angle: -0.5 }, { x, y, born: now + 70, angle: 0.35 });
  start(layer);
}

/** A trail of warm motes from where a card left the hand to where it lands. */
export function cardTrail(layer, from, to) {
  const now = performance.now();
  for (let index = 0; index < TRAIL_MOTES; index += 1) {
    const t = index / (TRAIL_MOTES - 1);
    const arc = Math.sin(t * Math.PI) * -60;
    layer.trails.push({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t + arc, born: now + t * 200, size: 3 + (index % 3) });
  }
  start(layer);
}

/** Drop everything on the overlay (screen change). */
export function clearFx(layer) {
  layer.numbers.length = 0;
  layer.splashes.length = 0;
  layer.slashes.length = 0;
  layer.trails.length = 0;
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
  const speed = layer.speed;
  layer.splashes = layer.splashes.filter((splash) => now - splash.born < SPLASH_LIFE * speed);
  for (const splash of layer.splashes) drawSplash(layer, splash, (now - splash.born) / (SPLASH_LIFE * speed));
  layer.slashes = layer.slashes.filter((slash) => now - slash.born < SLASH_LIFE * speed);
  for (const slash of layer.slashes) if (now >= slash.born) drawSlash(layer, slash, (now - slash.born) / (SLASH_LIFE * speed));
  layer.trails = layer.trails.filter((mote) => now - mote.born < TRAIL_LIFE * speed);
  for (const mote of layer.trails) if (now >= mote.born) drawMote(layer, mote, (now - mote.born) / (TRAIL_LIFE * speed));
  layer.particles = stepParticles(layer.particles, 16 / speed);
  drawParticles(context, layer.particles);
  layer.numbers = layer.numbers.filter((number) => now - number.born < NUMBER_LIFE * speed);
  for (const number of layer.numbers) drawNumber(layer, number, (now - number.born) / speed);
  const busy = layer.numbers.length + layer.splashes.length + layer.slashes.length + layer.trails.length + layer.particles.length;
  if (busy > 0) requestAnimationFrame(layer.tick);
  else layer.running = false;
}

/** A number `age` ms old (at normal speed): pops in to 1.3 over 120 ms, settles, holds at full strength while it
 * drifts up, and fades over its last 260 ms. */
function drawNumber(layer, number, age) {
  const { context } = layer;
  const pop = age < 120 ? 0.5 + (age / 120) * 0.8 : age < 230 ? 1.3 - ((age - 120) / 110) * 0.3 : 1;
  const t = Math.min(1, age / NUMBER_LIFE);
  const rise = 48 * (1 - (1 - t) * (1 - t));
  const alpha = age > NUMBER_LIFE - NUMBER_FADE ? Math.max(0, (NUMBER_LIFE - age) / NUMBER_FADE) : 1;
  context.save();
  context.globalAlpha = alpha;
  context.translate(number.x, number.y - rise);
  context.rotate(number.tilt);
  context.scale(pop, pop);
  context.font = `700 ${number.size}px 'Barlow Semi Condensed'`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.lineJoin = 'round';
  context.fillStyle = layer.colour(KIND_SPOT[number.kind] ?? '--coral');
  context.fillText(number.text, 4, 4);
  context.lineWidth = number.size / 6;
  context.strokeStyle = layer.colour('--ink');
  context.strokeText(number.text, 0, 0);
  context.fillStyle = layer.colour('--paper');
  context.fillText(number.text, 0, 0);
  context.restore();
}

/** An ink splash: a seeded star of blobs in the spot colour, thrown open fast and then fading. */
function drawSplash(layer, splash, t) {
  const { context } = layer;
  const grow = Math.min(1, (t * SPLASH_LIFE) / 130);
  const scale = (splash.small ? 0.55 : 1) * (0.4 + 0.75 * (1 - (1 - grow) * (1 - grow)));
  context.save();
  // Thrown open in the first quarter, then it stays as a stain and soaks away.
  context.globalAlpha = t < 0.5 ? 0.85 : 0.85 * (1 - (t - 0.5) / 0.5);
  context.translate(splash.x, splash.y);
  context.rotate((splash.seed % 12) * 0.5);
  context.scale(scale, scale);
  context.fillStyle = layer.colour(splash.spot);
  context.beginPath();
  for (let index = 0; index < 18; index += 1) {
    const angle = (index / 18) * Math.PI * 2;
    const reach = index % 2 === 0 ? 46 + ((splash.seed * 31 + index * 17) % 22) : 26;
    const x = Math.cos(angle) * reach;
    const y = Math.sin(angle) * reach;
    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
  context.closePath();
  context.fill();
  for (let index = 0; index < 5; index += 1) {
    const angle = ((splash.seed * 13 + index * 71) % 360) * (Math.PI / 180);
    const reach = 62 + ((splash.seed + index * 23) % 18);
    context.beginPath();
    context.arc(Math.cos(angle) * reach, Math.sin(angle) * reach, 4 + (index % 3) * 2, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
}

/** A slash arc: a crescent swept across the target, drawn on over its first third and then fading. */
function drawSlash(layer, slash, t) {
  const { context } = layer;
  const sweep = Math.min(1, t / 0.35);
  context.save();
  context.globalAlpha = t < 0.5 ? 1 : 1 - (t - 0.5) / 0.5;
  context.translate(slash.x, slash.y);
  context.rotate(slash.angle);
  context.lineCap = 'round';
  context.strokeStyle = layer.colour('--paper');
  context.shadowColor = layer.colour('--coral');
  context.shadowBlur = 12;
  context.lineWidth = 5;
  context.beginPath();
  context.arc(0, 40, 70, Math.PI * 1.15, Math.PI * (1.15 + 0.7 * sweep));
  context.stroke();
  context.lineWidth = 2;
  context.strokeStyle = layer.colour('--ink');
  context.shadowBlur = 0;
  context.beginPath();
  context.arc(0, 44, 70, Math.PI * 1.2, Math.PI * (1.2 + 0.6 * sweep));
  context.stroke();
  context.restore();
}

/** A trail mote: a warm point of light that swells and fades. */
function drawMote(layer, mote, t) {
  const { context } = layer;
  context.save();
  context.globalAlpha = 1 - t;
  context.fillStyle = layer.colour('--amber');
  context.shadowColor = layer.colour('--amber');
  context.shadowBlur = 10;
  context.beginPath();
  context.arc(mote.x, mote.y, mote.size * (1 + t), 0, Math.PI * 2);
  context.fill();
  context.restore();
}

/** The centre of an element in stage pixels (the stage may be scaled to the window). */
export function stageCentre(stage, element, offsetY = 0) {
  const stageBox = stage.getBoundingClientRect();
  const box = element.getBoundingClientRect();
  const scale = stageBox.width / 1280;
  return { x: (box.left + box.width / 2 - stageBox.left) / scale, y: (box.top + box.height / 2 - stageBox.top) / scale + offsetY };
}

/** How long each mark stays up (ms), the motes in a trail, and the spot colour token behind each kind. */
const NUMBER_LIFE = 1400;
const NUMBER_FADE = 300;
const SPLASH_LIFE = 1400;
const SLASH_LIFE = 300;
const TRAIL_LIFE = 420;
const TRAIL_MOTES = 14;
const KIND_SPOT = { damage: '--coral', guard: '--teal', heal: '--teal', status: '--murk', energy: '--amber', blocked: '--teal' };

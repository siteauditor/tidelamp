// The printed look, generated once at boot from a fixed seed: a small tiling paper-grain texture, a fainter
// table grain, and the jittered ink edges (SVG masks) every printed component draws its 2px border with.
// Colours are read from the design tokens, so no colour value is written here.

import { createStreams, nextFloat } from '../core/seededRandom.js';

/** Edge variants by component, sized to each component's usual proportions so the jitter looks even. */
const EDGE_SHAPES = {
  card: [192, 264],
  plate: [200, 96],
  tab: [128, 40],
  square: [32, 32],
  slip: [288, 96],
  sheet: [560, 400],
  chip: [40, 24],
  flag: [96, 56],
  island: [64, 64],
  panel: [400, 240],
  bar: [168, 16],
};

/** Write the grain and edge textures into CSS custom properties on the document root. */
export function installPrintedLook(doc = document) {
  const root = doc.documentElement;
  const tokens = getComputedStyle(root);
  const ink = tokens.getPropertyValue('--ink').trim();
  const paper = tokens.getPropertyValue('--paper').trim();
  root.style.setProperty('--grain', `url("${grainTexture(doc, ink, 'paper-grain', 0.07, 0.16)}")`);
  root.style.setProperty('--table-grain', `url("${grainTexture(doc, paper, 'table-grain', 0.03, 0.05)}")`);
  for (const [name, [width, height]] of Object.entries(EDGE_SHAPES)) {
    root.style.setProperty(`--edge-${name}`, `url("${inkEdgeMask(doc, name, width, height)}")`);
  }
}

/**
 * Markup for a standalone SVG image: parsed by the HTML parser, which gives the element its namespace,
 * then serialized, which writes that namespace out, so the result loads as an image.
 */
export function svgImageUrl(doc, markup) {
  const holder = doc.createElement('div');
  holder.innerHTML = markup;
  const text = new XMLSerializer().serializeToString(holder.firstElementChild);
  return `data:image/svg+xml,${encodeURIComponent(text)}`;
}

/** A 160px tiling speckle texture: sparse ink flecks plus faint fibres, as a PNG data URL. */
export function grainTexture(doc, colour, seed, density, strength) {
  const size = 160;
  const canvas = doc.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  const rng = createStreams(seed);
  context.fillStyle = colour;
  for (let index = 0; index < size * size * density; index += 1) {
    const x = Math.floor(nextFloat(rng, 'map') * size);
    const y = Math.floor(nextFloat(rng, 'map') * size);
    context.globalAlpha = strength * (0.3 + nextFloat(rng, 'map') * 0.7);
    context.fillRect(x, y, 1, 1);
  }
  context.lineWidth = 1;
  context.strokeStyle = colour;
  for (let index = 0; index < 18; index += 1) {
    const x = nextFloat(rng, 'shuffle') * size;
    const y = nextFloat(rng, 'shuffle') * size;
    const angle = nextFloat(rng, 'shuffle') * Math.PI;
    const length = 4 + nextFloat(rng, 'shuffle') * 10;
    context.globalAlpha = strength * 0.5;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
    context.stroke();
  }
  return canvas.toDataURL('image/png');
}

/** A rectangle outline whose edges wander by under a pixel, as an SVG mask data URL. */
export function inkEdgeMask(doc, seed, width, height) {
  const path = jitteredRectPath(seed, width, height, 1.1, 0.55);
  return svgImageUrl(doc, `<svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">`
    + `<path d="${path}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="miter" vector-effect="non-scaling-stroke"/></svg>`);
}

/** The outline path: corners stay square, each side is cut into short runs with a small sideways wobble. */
export function jitteredRectPath(seed, width, height, inset, wobble) {
  const rng = createStreams(`edge-${seed}`);
  const jitter = () => (nextFloat(rng, 'combat') * 2 - 1) * wobble;
  const left = inset;
  const top = inset;
  const right = width - inset;
  const bottom = height - inset;
  const points = [[left, top]];
  const side = (fromX, fromY, toX, toY, normalX, normalY) => {
    const length = Math.hypot(toX - fromX, toY - fromY);
    const steps = Math.max(2, Math.round(length / 14));
    for (let step = 1; step < steps; step += 1) {
      const t = step / steps;
      const push = jitter();
      points.push([fromX + (toX - fromX) * t + normalX * push, fromY + (toY - fromY) * t + normalY * push]);
    }
    points.push([toX, toY]);
  };
  side(left, top, right, top, 0, 1);
  side(right, top, right, bottom, 1, 0);
  side(right, bottom, left, bottom, 0, 1);
  side(left, bottom, left, top, 1, 0);
  return `M${points.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join('L')}Z`;
}

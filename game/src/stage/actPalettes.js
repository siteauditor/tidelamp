// The look of each act: sky, fog, sea, moon and lantern colours and the colour grade the post pass applies.
// Shallows is a teal dusk, the Wreckfields rust under a green fog, the Deep near black with living light and rain.
import { Color } from 'three';

const ACTS = {
  1: {
    name: 'Shallows',
    skyZenith: '#07131f', skyMid: '#123445', skyHorizon: '#3b7179', duskGlow: '#c98a5c', duskStrength: 0.55,
    fog: '#2b5862', fogDensity: 0.0055,
    seaDeep: '#04161e', seaShallow: '#1d6a69', seaScatter: '#2f8c86', foam: '#cfe5df',
    moon: '#cfe0ff', moonDisc: '#f6f1df', moonStrength: 1.0, stars: 0.75,
    lantern: '#ffb35c', hemiSky: '#2a4f63', hemiGround: '#05080a',
    cloud: '#29495a', cloudLit: '#7da2b0',
    rock: '#1b2326', sand: '#3a3a33',
    biolum: 0, biolumColor: '#45f0d0', rain: 0, mist: 0.55, spriteTint: '#f2f6f4',
    grade: { shadows: [-0.02, 0.035, 0.05], highlights: [0.06, 0.025, -0.03], saturation: 1.06, contrast: 1.06, exposure: 1.0 },
  },
  2: {
    name: 'Wreckfields',
    skyZenith: '#0d0e0b', skyMid: '#2a2a1c', skyHorizon: '#5d6040', duskGlow: '#a8532b', duskStrength: 0.7,
    fog: '#4b5539', fogDensity: 0.0095,
    seaDeep: '#0d150e', seaShallow: '#3b4a29', seaScatter: '#55603a', foam: '#d3d5bd',
    moon: '#dde4c6', moonDisc: '#efe6c6', moonStrength: 0.85, stars: 0.35,
    lantern: '#ffa94f', hemiSky: '#3c4230', hemiGround: '#080806',
    cloud: '#3b3d2b', cloudLit: '#8e8a62',
    rock: '#241c17', sand: '#3b3022',
    biolum: 0, biolumColor: '#c8e060', rain: 0, mist: 0.9, spriteTint: '#eeeadb',
    grade: { shadows: [0.0, 0.04, 0.0], highlights: [0.08, 0.02, -0.05], saturation: 0.92, contrast: 1.1, exposure: 0.98 },
  },
  3: {
    name: 'The Deep',
    skyZenith: '#010205', skyMid: '#03060c', skyHorizon: '#0b1320', duskGlow: '#1a2c4a', duskStrength: 0.4,
    fog: '#08101b', fogDensity: 0.0075,
    seaDeep: '#010306', seaShallow: '#05141c', seaScatter: '#0b2a33', foam: '#9fc4cf',
    moon: '#9db7dd', moonDisc: '#c9d6ea', moonStrength: 0.7, stars: 0.15,
    lantern: '#ffae5e', hemiSky: '#0d1a2a', hemiGround: '#000000',
    cloud: '#0b1420', cloudLit: '#3d5874',
    rock: '#0e1215', sand: '#14181a',
    biolum: 1, biolumColor: '#3ff0d6', rain: 1, mist: 0.7, spriteTint: '#d6deea',
    grade: { shadows: [-0.01, 0.01, 0.05], highlights: [-0.02, 0.05, 0.07], saturation: 1.08, contrast: 1.14, exposure: 1.02 },
  },
};

/** The palette for an act, with every colour already turned into a linear three.js Color. */
export function paletteFor(act) {
  const source = ACTS[act] ?? ACTS[1];
  const palette = { act: ACTS[act] ? act : 1 };
  for (const [key, value] of Object.entries(source)) {
    palette[key] = typeof value === 'string' && value.startsWith('#') ? new Color(value) : value;
  }
  return palette;
}

/** Blend two palettes for a glide between acts; t runs 0..1. */
export function mixPalettes(from, to, t) {
  const out = { act: t < 0.5 ? from.act : to.act };
  for (const key of Object.keys(to)) {
    const a = from[key];
    const b = to[key];
    if (a instanceof Color) out[key] = a.clone().lerp(b, t);
    else if (typeof b === 'number' && typeof a === 'number') out[key] = a + (b - a) * t;
    else if (key === 'grade') out[key] = mixGrade(a, b, t);
    else out[key] = t < 0.5 ? a : b;
  }
  return out;
}

function mixGrade(a, b, t) {
  const lerp = (x, y) => x + (y - x) * t;
  return {
    shadows: a.shadows.map((v, i) => lerp(v, b.shadows[i])),
    highlights: a.highlights.map((v, i) => lerp(v, b.highlights[i])),
    saturation: lerp(a.saturation, b.saturation),
    contrast: lerp(a.contrast, b.contrast),
    exposure: lerp(a.exposure, b.exposure),
  };
}

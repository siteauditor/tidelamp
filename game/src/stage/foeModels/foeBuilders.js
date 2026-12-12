// Which builder makes which foe kind, with its eye colour and skin tint. A kind with no builder of its own
// borrows the nearest archetype until it gets one, so every fight in the roster always has bodies.
import * as wreckCrab from './wreckCrab.js';
import * as gullWraith from './gullWraith.js';
import * as kelpStrangler from './kelpStrangler.js';

const BUILDERS = {
  wreckCrab: { module: wreckCrab },
  gullWraith: { module: gullWraith },
  kelpStrangler: { module: kelpStrangler },
};

// stand-ins until each kind has its own model: archetype and eye colour
const STAND_INS = {
  brineLeech: ['kelpStrangler', '#f2f0d6'],
  drownedBosun: ['kelpStrangler', '#7dffb0'],
  bellDiver: ['wreckCrab', '#ff4a32'],
  rustEel: ['kelpStrangler', '#ff8a2a'],
  siltSpitter: ['wreckCrab', '#e8d04a'],
  lampMoth: ['gullWraith', '#fff1b0'],
  barnacleBrute: ['wreckCrab', '#5fe8d8'],
  harpoonWight: ['kelpStrangler', '#7ab8ff'],
  broodHulk: ['wreckCrab', '#ff5ad0'],
  motherOfHulls: ['wreckCrab', '#ff7a3a'],
  hullCrab: ['wreckCrab', '#ffc24a'],
  lanternAngler: ['kelpStrangler', '#fff27a'],
  tideRay: ['gullWraith', '#4ae8ff'],
  choirWisp: ['gullWraith', '#c08aff'],
  moonfish: ['wreckCrab', '#dfe8ff'],
  abyssWarden: ['kelpStrangler', '#ff3a3a'],
  undertow: ['kelpStrangler', '#ffffff'],
};

/** The builder module and eye colour for a kind. */
export function builderFor(kind) {
  if (BUILDERS[kind]) return { module: BUILDERS[kind].module, eyeColour: BUILDERS[kind].module.EYE_COLOUR };
  const [archetype, eyeColour] = STAND_INS[kind] ?? ['wreckCrab', '#ffb03a'];
  return { module: BUILDERS[archetype].module, eyeColour };
}

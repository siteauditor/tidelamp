// Rendered actor sprites that exist in game/assets/sprites/. The stage loads only what is listed here, so no
// missing file ever reaches the console; a kind not listed keeps its low-poly body. Per entry:
//   poses: which of <kind>_attack.webp, <kind>_hit.webp, <kind>_n.webp exist ('attack', 'hit', 'normal')
//   waterline: fraction of the image height, from the top, where the figure meets the water (base below it);
//     1 for a flyer, whose whole picture hangs above the water
//   head: [u, v] of the top of the head in the image, for anchors
//   lantern: [u, v] of the lantern glass (keeper only), where the warm light hangs
//   hover: height above the water for flyers, as a share of the figure's size
//   scale: drawn this much larger, for a figure that fills only part of its frame
const ALL = ['attack', 'hit', 'normal'];
const NORMAL = ['normal'];

export const SPRITES = {
  keeper: { waterline: 0.78, head: [0.34, 0.16], lantern: [0.933, 0.3], poses: NORMAL },
  // the Shallows
  wreckCrab: { waterline: 0.64, head: [0.587, 0.053], poses: ALL },
  gullWraith: { waterline: 1, hover: 0.12, scale: 1.15, head: [0.245, 0.037], poses: ALL },
  kelpStrangler: { waterline: 0.85, head: [0.622, 0.047], poses: NORMAL },
  brineLeech: { waterline: 0.86, head: [0.232, 0.037], poses: ALL },
  siltSpitter: { waterline: 0.72, head: [0.657, 0.06], poses: NORMAL },
  lampMoth: { waterline: 1, hover: 0.04, scale: 1.35, head: [0.286, 0.05], poses: NORMAL },
  // the Wreckfields
  drownedBosun: { waterline: 0.86, head: [0.651, 0.037], poses: NORMAL },
  bellDiver: { waterline: 0.86, head: [0.506, 0.037], poses: NORMAL },
  rustEel: { waterline: 0.88, head: [0.508, 0.037], poses: NORMAL },
  barnacleBrute: { waterline: 0.86, head: [0.72, 0.037], poses: NORMAL },
  harpoonWight: { waterline: 0.85, head: [0.597, 0.037], poses: NORMAL },
  broodHulk: { waterline: 0.8, head: [0.596, 0.041], poses: NORMAL },
  motherOfHulls: { waterline: 0.68, head: [0.671, 0.043], poses: NORMAL },
  hullCrab: { waterline: 0.66, head: [0.631, 0.05], poses: NORMAL },
  // the Deep
  lanternAngler: { waterline: 0.78, head: [0.235, 0.043], poses: NORMAL },
  tideRay: { waterline: 0.72, head: [0.371, 0.043], poses: NORMAL },
  choirWisp: { waterline: 1, hover: 0.12, scale: 1.1, head: [0.576, 0.062], poses: NORMAL },
  moonfish: { waterline: 0.84, head: [0.357, 0.038], poses: NORMAL },
  abyssWarden: { waterline: 0.8, head: [0.685, 0.052], poses: NORMAL },
  undertow: { waterline: 0.82, head: [0.401, 0.05], poses: NORMAL },
};

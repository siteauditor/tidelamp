// Rendered actor sprites that exist in game/assets/sprites/. The stage loads only what is listed here, so no
// missing file ever reaches the console; a kind not listed keeps its low-poly body. Per entry:
//   poses: which of <kind>_attack.webp, <kind>_hit.webp, <kind>_n.webp exist ('attack', 'hit', 'normal')
//   waterline: fraction of the image height, from the top, where the figure meets the water (base below it)
//   head: [u, v] of the top of the head in the image, for anchors
//   lantern: [u, v] of the lantern glass (keeper only), where the warm light hangs
export const SPRITES = {
  keeper: { waterline: 0.78, head: [0.34, 0.16], lantern: [0.933, 0.3] },
  wreckCrab: { waterline: 0.64, head: [0.58, 0.06] },
};

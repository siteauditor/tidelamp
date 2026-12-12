// Rendered backdrop plates that exist in game/assets/plates/. The stage loads only what is listed here, so no
// missing file reaches the console; without a plate the real-time sky, islands and beacon stand in. Keys are the
// file names without .webp: act<N>_sky, act<N>_far, act<N>_mid, fore_left, fore_right. Per entry, all optional:
//   horizon: fraction of the image height, from the top, where the sea's horizon (or the waterline) sits
//   moon: [u, v] of the moon in a sky plate; the strip turns so it stands on the real moon, the real-time glow
//     is laid over it, and without a horizon given the moon's elevation places the horizon too
//   arc: degrees of the view the plate spans (sky, far and mid wrap round the camera)
const SKY = { moon: [0.38, 0.35] };

export const PLATES = {
  act1_sky: SKY,
  // each waterline sits at or above where the plate's islands end, so their bases go under the sea
  act1_far: { horizon: 0.88 },
  act1_mid: { horizon: 0.84 },
  act2_sky: SKY,
  act2_far: { horizon: 0.88 },
  act2_mid: { horizon: 0.86 },
  act3_sky: SKY,
  act3_far: { horizon: 0.88 },
  act3_mid: { horizon: 0.86 },
  fore_left: {},
  fore_right: {},
};

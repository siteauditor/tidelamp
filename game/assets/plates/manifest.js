// Rendered backdrop plates that exist in game/assets/plates/. The stage loads only what is listed here, so no
// missing file reaches the console; without a plate the real-time sky, islands and beacon stand in. Keys are the
// file names without .webp: act<N>_sky, act<N>_far, act<N>_mid, fore_left, fore_right. Per entry, all optional:
//   horizon: fraction of the image height, from the top, where the sea's horizon (or the waterline) sits
//   moon: [u, v] of the moon in a sky plate; the real-time glow and the glitter path are put under it
//   arc: degrees of the view the plate spans (sky, far and mid wrap round the camera)
export const PLATES = {};

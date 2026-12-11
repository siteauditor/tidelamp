// Screen shake for heavy hits on the keeper: a short, decaying jolt of the current screen, off when the
// setting says so or motion is reduced. Offsets are fixed, not random, so every shake looks the same.

const JOLTS = [[6, -3], [-5, 4], [4, 2], [-3, -2], [2, 1], [0, 0]];

/** Shake `element` with a strength from 0 to 1. */
export function shakeScreen(element, strength, settings) {
  if (!settings.shake || settings.reducedMotion || !element) return;
  const amount = Math.min(1, Math.max(0.3, strength));
  const frames = JOLTS.map(([x, y]) => ({ transform: `translate(${x * amount}px, ${y * amount}px)` }));
  element.animate(frames, { duration: 260 * settings.speed, easing: 'linear' });
}

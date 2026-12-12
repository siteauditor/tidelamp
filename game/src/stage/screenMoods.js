// The light and weather each screen asks for, glided between like the camera: exposure, how much colour is
// left, warmth, how bright the lantern and the Far Beacon burn, and how calm the sea lies.
const MOODS = {
  title: { exposure: 1.05, desaturate: 0, warmth: 0.2, lantern: 1, beacon: 1, calm: 0.85 },
  chart: { exposure: 0.62, desaturate: 0.15, warmth: 0.1, lantern: 1, beacon: 0.7, calm: 0.7 },
  combat: { exposure: 1, desaturate: 0, warmth: 0, lantern: 1, beacon: 0.6, calm: 1 },
  bossIntro: { exposure: 0.92, desaturate: 0.05, warmth: 0, lantern: 1, beacon: 0.4, calm: 1.25 },
  reward: { exposure: 1.08, desaturate: 0, warmth: 0.35, lantern: 1, beacon: 0.8, calm: 0.5 },
  summaryWin: { exposure: 1.12, desaturate: 0, warmth: 0.8, lantern: 1, beacon: 1.6, calm: 0.4 },
  summaryLoss: { exposure: 0.72, desaturate: 0.72, warmth: 0, lantern: 0, beacon: 0.25, calm: 0.75 },
};

const KEYS = ['exposure', 'desaturate', 'warmth', 'lantern', 'beacon', 'calm'];

/** The mood for a screen; unknown screens read as combat. */
export function screenMood(mode) {
  return { ...(MOODS[mode] ?? MOODS.combat) };
}

/** Move mood a toward mood b by k (0..1). */
export function blendMood(a, b, k) {
  const out = {};
  for (const key of KEYS) out[key] = a[key] + (b[key] - a[key]) * k;
  return out;
}

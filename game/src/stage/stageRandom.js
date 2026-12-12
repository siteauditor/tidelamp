// Seeded randomness for placing things on the stage, so the same seed always builds the same sea.

/** A small seeded random stream returning numbers in [0, 1). */
export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Turn any seed (number or string) into an unsigned 32-bit integer. */
export function hashSeed(seed) {
  const text = String(seed ?? 'tidelamp');
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** A value noise in 2D, cheap and smooth, for shaping rocks and the seabed. */
export function valueNoise2(seed) {
  const table = new Float32Array(256);
  const rng = mulberry(seed);
  for (let i = 0; i < 256; i += 1) table[i] = rng();
  const at = (x, y) => table[((x * 73856093) ^ (y * 19349663)) & 255];
  return (x, y) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = at(ix, iy);
    const b = at(ix + 1, iy);
    const c = at(ix, iy + 1);
    const d = at(ix + 1, iy + 1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
}

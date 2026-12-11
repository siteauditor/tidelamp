// Seeded randomness for the rules engine. Every draw comes from a named stream kept in the game state
// as a plain unsigned 32-bit number, so a run is reproducible from its seed and survives JSON saves.
// Streams are separate so that, say, the map layout never changes because a shuffle happened earlier.

/** The independent streams a run uses. */
export const STREAMS = Object.freeze(['map', 'shuffle', 'rewards', 'enemy', 'events', 'combat']);

/** Turn any seed text or number into an unsigned 32-bit seed (FNV-1a over the text). */
export function seedFromText(seed) {
  const text = String(seed);
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/** One state per stream, all derived from the run seed. */
export function createStreams(seed) {
  const base = seedFromText(seed);
  const streams = {};
  STREAMS.forEach((name, index) => {
    streams[name] = (base ^ Math.imul(index + 1, 0x9e3779b9)) >>> 0;
  });
  return streams;
}

/** Advance a stream one step (mulberry32) and return a float in [0, 1). Mutates `rng[stream]`. */
export function nextFloat(rng, stream) {
  if (typeof rng[stream] !== 'number') throw new Error(`seededRandom: unknown stream ${stream}`);
  let value = (rng[stream] + 0x6d2b79f5) >>> 0;
  rng[stream] = value;
  value = Math.imul(value ^ (value >>> 15), value | 1);
  value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
  return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
}

/** A whole number in [0, count). */
export function randomInt(rng, stream, count) {
  return Math.floor(nextFloat(rng, stream) * count);
}

/** One element of a non-empty list. */
export function pickOne(rng, stream, list) {
  return list[randomInt(rng, stream, list.length)];
}

/** Fisher-Yates shuffle in place, returning the same array. */
export function shuffleInPlace(rng, stream, list) {
  for (let index = list.length - 1; index > 0; index -= 1) {
    const swap = randomInt(rng, stream, index + 1);
    const held = list[index];
    list[index] = list[swap];
    list[swap] = held;
  }
  return list;
}

/** Pick an entry by its `weight` (entries with weight 0 or less are never picked); null when none can be. */
export function weightedPick(rng, stream, entries) {
  const total = entries.reduce((sum, entry) => sum + Math.max(0, entry.weight), 0);
  if (total <= 0) return null;
  let roll = nextFloat(rng, stream) * total;
  for (const entry of entries) {
    const weight = Math.max(0, entry.weight);
    if (roll < weight) return entry;
    roll -= weight;
  }
  return entries.filter((entry) => entry.weight > 0).at(-1) ?? null;
}

/** A short printable seed for new runs, drawn from a stream (never from the clock). */
export function seedLabel(value) {
  const alphabet = 'BCDFGHJKLMNPQRSTVWXZ23456789';
  let number = value >>> 0;
  let label = '';
  for (let index = 0; index < 6; index += 1) {
    label += alphabet[number % alphabet.length];
    number = Math.floor(number / alphabet.length);
  }
  return label;
}

// The Murk: every enemy, elite and boss with its move table. A move has an intent type for its signal flag,
// optional attack damage (dmg, hits), extra effects (fx), a weight, a cooldown in turns, and conditions
// (hpBelow, hpAbove, tide, alliesAtMost, alliesAtLeast). `opener` scripts the first moves; `pattern` replaces
// weighted picks with a fixed cycle; `phase2` takes over at half HP with a visible change. Each enemy asks the
// player one question, written in `question` for the tooltip.

const ENEMIES = [
  // ---- Act 1, the Shallows ----
  {
    id: 'wreckCrab', name: 'Wreck Crab', act: 1, tier: 'regular', hp: [20, 24], traits: ['stranded'], art: 'crab',
    question: 'Its shell cracks when the water leaves: strike it at low tide.',
    moves: {
      pinch: { intent: 'attack', dmg: 6, weight: 3 },
      hunker: { intent: 'guard', fx: [{ op: 'guard', n: 8, to: 'self' }], weight: 2, cooldown: 1 },
      scuttle: { intent: 'attack', dmg: 3, hits: 2, weight: 2 },
    },
    opener: ['pinch'],
  },
  {
    id: 'gullWraith', name: 'Gull Wraith', act: 1, tier: 'regular', hp: [16, 19], traits: ['swell'], art: 'gull',
    question: 'It dives hardest on the flood: Guard up before high tide rounds.',
    moves: {
      dive: { intent: 'attack', dmg: 4, hits: 2, weight: 3 },
      shriek: { intent: 'debuff', fx: [{ op: 'status', status: 'fogbound', n: 1, to: 'player' }, { op: 'status', status: 'soaked', n: 2, to: 'player' }], weight: 2, cooldown: 2 },
      rake: { intent: 'attack', dmg: 7, weight: 2, tide: 'high' },
    },
  },
  {
    id: 'kelpStrangler', name: 'Kelp Strangler', act: 1, tier: 'regular', hp: [26, 30], traits: ['submerged'], art: 'kelp',
    question: 'It grows every turn it lives: race it down before it doubles.',
    moves: {
      entangle: { intent: 'attack+debuff', dmg: 5, fx: [{ op: 'status', status: 'soaked', n: 2, to: 'player' }], weight: 2 },
      grow: { intent: 'buff', fx: [{ op: 'status', status: 'kindle', n: 2, to: 'self' }, { op: 'guard', n: 5, to: 'self' }], weight: 3, cooldown: 1 },
      squeeze: { intent: 'attack', dmg: 9, weight: 2, hpBelow: 0.75 },
    },
    opener: ['grow'],
  },
  {
    id: 'brineLeech', name: 'Brine Leech', act: 1, tier: 'regular', hp: [22, 25], traits: [], art: 'leech',
    question: 'Its salt keeps working after the bite: end the fight before Brine piles up.',
    moves: {
      latch: { intent: 'attack+debuff', dmg: 4, fx: [{ op: 'status', status: 'brine', n: 3, to: 'player' }], weight: 3 },
      siphon: { intent: 'attack', dmg: 6, fx: [{ op: 'heal', n: 4, to: 'self' }], weight: 2, hpBelow: 0.8 },
      coil: { intent: 'guard', fx: [{ op: 'guard', n: 9, to: 'self' }], weight: 1, cooldown: 2 },
    },
  },

  // ---- Act 1 boss ----
  {
    id: 'bellDiver', name: 'The Bell Diver', act: 1, tier: 'boss', hp: [118, 118], traits: [], art: 'bellDiver',
    question: 'Every third turn it plunges with everything: hold Guard for the bell, moor your best block.',
    moves: {
      toll: { intent: 'attack+guard', dmg: 8, fx: [{ op: 'guard', n: 6, to: 'self' }] },
      wind: { intent: 'charging', next: 'plunge' },
      plunge: { intent: 'attack', dmg: 30 },
    },
    pattern: ['toll', 'wind', 'plunge'],
    phase2: {
      name: 'The Bell Diver, flooded',
      traits: ['swell'],
      onEnter: [{ op: 'guard', n: 12, to: 'self' }, { op: 'status', status: 'kindle', n: 2, to: 'self' }],
      moves: {
        clang: { intent: 'attack+debuff', dmg: 6, hits: 2, fx: [{ op: 'status', status: 'soaked', n: 2, to: 'player' }] },
        wind: { intent: 'charging', next: 'plunge' },
        plunge: { intent: 'attack', dmg: 34 },
      },
      pattern: ['clang', 'wind', 'plunge'],
    },
  },

  // ---- summoned helpers ----
  {
    id: 'hullCrab', name: 'Hull Crab', act: 2, tier: 'minion', hp: [9, 11], traits: ['stranded'], art: 'crab',
    question: 'Small, many and armoured: hit them all at once.',
    moves: {
      nip: { intent: 'attack', dmg: 4, weight: 2 },
      brace: { intent: 'guard', fx: [{ op: 'guard', n: 5, to: 'self' }], weight: 1, cooldown: 1 },
    },
  },
];

const BY_ID = new Map(ENEMIES.map((enemy) => [enemy.id, enemy]));

/** An enemy definition by id. Throws on an unknown id. */
export function getEnemyDef(id) {
  const def = BY_ID.get(id);
  if (!def) throw new Error(`enemyRoster: unknown enemy ${id}`);
  return def;
}

/** The move table an enemy uses right now (its phase 2 table once it has crossed half HP). */
export function activeMoves(enemy) {
  const def = getEnemyDef(enemy.id);
  return enemy.phase === 2 && def.phase2 ? def.phase2.moves : def.moves;
}

/** The fixed move cycle an enemy follows right now, or null when it picks by weight. */
export function activePattern(enemy) {
  const def = getEnemyDef(enemy.id);
  return enemy.phase === 2 && def.phase2 ? def.phase2.pattern ?? null : def.pattern ?? null;
}

/** Every enemy id, in roster order. */
export const ENEMY_IDS = Object.freeze(ENEMIES.map((enemy) => enemy.id));

/** Encounters by act and kind: each is the list of enemies that appear together, left to right. */
export const ENCOUNTERS = Object.freeze({
  1: {
    easy: [['wreckCrab'], ['gullWraith', 'gullWraith'], ['brineLeech']],
    hard: [['wreckCrab', 'kelpStrangler'], ['gullWraith', 'brineLeech', 'wreckCrab'], ['kelpStrangler', 'gullWraith'], ['brineLeech', 'wreckCrab', 'gullWraith']],
    elite: [['kelpStrangler', 'kelpStrangler']],
    boss: [['bellDiver']],
  },
});

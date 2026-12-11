// The Murk: every enemy, elite and boss with its move table. A move has an intent type for its signal flag,
// optional attack damage (dmg, hits, pierce), extra effects (fx), a weight, a cooldown in turns, and conditions
// (hpBelow, hpAbove, tide, alliesAtMost, alliesAtLeast). `opener` scripts the first moves; `pattern` replaces
// weighted picks with a fixed cycle; `phase2` takes over at half HP with a visible change; `hooks` react to the
// fight like keepsakes do. Each enemy asks the player one question, written in `question` for the tooltip.

const ENEMIES = [
  // ---- Act 1, the Shallows ----
  { id: 'wreckCrab', name: 'Wreck Crab', act: 1, tier: 'regular', hp: [20, 24], traits: ['stranded'],
    question: 'Its shell cracks when the water leaves: strike it at low tide.',
    moves: {
      pinch: { intent: 'attack', dmg: 6, weight: 3 },
      hunker: { intent: 'guard', fx: [self('guard', { n: 8 })], weight: 2, cooldown: 1 },
      scuttle: { intent: 'attack', dmg: 3, hits: 2, weight: 2 },
    },
    opener: ['pinch'] },
  { id: 'gullWraith', name: 'Gull Wraith', act: 1, tier: 'regular', hp: [16, 19], traits: ['swell'],
    question: 'It dives hardest on the flood: Guard up before high tide rounds.',
    moves: {
      dive: { intent: 'attack', dmg: 4, hits: 2, weight: 3 },
      shriek: { intent: 'debuff', fx: [onPlayer('fogbound', 1), onPlayer('soaked', 2)], weight: 2, cooldown: 2 },
      rake: { intent: 'attack', dmg: 7, weight: 2, tide: 'high' },
    } },
  { id: 'kelpStrangler', name: 'Kelp Strangler', act: 1, tier: 'regular', hp: [26, 30], traits: ['submerged'],
    question: 'It grows every turn it lives: race it down before it doubles.',
    moves: {
      entangle: { intent: 'attack+debuff', dmg: 5, fx: [onPlayer('soaked', 2)], weight: 2 },
      grow: { intent: 'buff', fx: [self('status', { status: 'kindle', n: 2 }), self('guard', { n: 5 })], weight: 3, cooldown: 1 },
      squeeze: { intent: 'attack', dmg: 9, weight: 2, hpBelow: 0.75 },
    },
    opener: ['grow'] },
  { id: 'brineLeech', name: 'Brine Leech', act: 1, tier: 'regular', hp: [22, 25], traits: [],
    question: 'Its salt keeps working after the bite: end the fight before Brine piles up.',
    moves: {
      latch: { intent: 'attack+debuff', dmg: 4, fx: [onPlayer('brine', 3)], weight: 3 },
      siphon: { intent: 'attack', dmg: 6, fx: [self('heal', { n: 4 })], weight: 2, hpBelow: 0.8 },
      coil: { intent: 'guard', fx: [self('guard', { n: 9 })], weight: 1, cooldown: 2 },
    } },
  { id: 'drownedBosun', name: 'Drowned Bosun', act: 1, tier: 'elite', hp: [56, 60], traits: ['submerged'],
    question: 'It battens down behind a wall of Guard: Brine goes straight through it.',
    moves: {
      batten: { intent: 'attack+guard', dmg: 6, fx: [self('guard', { n: 8 })], weight: 2, cooldown: 1 },
      keelhaul: { intent: 'attack', dmg: 14, weight: 3 },
      bellow: { intent: 'buff', fx: [self('status', { status: 'kindle', n: 3 })], weight: 1, cooldown: 3 },
    },
    opener: ['batten'] },
  { id: 'bellDiver', name: 'The Bell Diver', act: 1, tier: 'boss', hp: [92, 92], traits: [],
    question: 'Every third turn it plunges with everything: hold Guard for the bell, moor your best block.',
    moves: {
      toll: { intent: 'attack+guard', dmg: 7, fx: [self('guard', { n: 6 })] },
      wind: { intent: 'charging', next: 'plunge' },
      plunge: { intent: 'attack', dmg: 20 },
    },
    pattern: ['toll', 'wind', 'plunge'],
    phase2: {
      name: 'The Bell Diver, flooded', traits: ['swell'],
      onEnter: [self('guard', { n: 10 }), self('status', { status: 'kindle', n: 1 })],
      moves: {
        clang: { intent: 'attack+debuff', dmg: 5, hits: 2, fx: [onPlayer('soaked', 1)] },
        wind: { intent: 'charging', next: 'plunge' },
        plunge: { intent: 'attack', dmg: 22 },
      },
      pattern: ['clang', 'wind', 'plunge'],
    } },

  // ---- Act 2, the Wreckfields ----
  { id: 'rustEel', name: 'Rust Eel', act: 2, tier: 'regular', hp: [34, 38], traits: ['submerged'],
    question: 'Its bite rusts your strikes: lean on Guard and Brine while you are Rusted.',
    moves: {
      bite: { intent: 'attack+debuff', dmg: 7, fx: [onPlayer('rusted', 2)], weight: 3 },
      coil: { intent: 'guard', fx: [self('guard', { n: 11 })], weight: 2, cooldown: 1 },
      thrash: { intent: 'attack', dmg: 5, hits: 2, weight: 2 },
    },
    opener: ['bite'] },
  { id: 'siltSpitter', name: 'Silt Spitter', act: 2, tier: 'regular', hp: [34, 38], traits: ['stranded'],
    question: 'It fouls your deck with Silt: kill it before your draws clog.',
    moves: {
      spit: { intent: 'debuff', fx: [{ op: 'create', card: 'silt', to: 'discard', count: 2 }], weight: 2, cooldown: 1 },
      slap: { intent: 'attack', dmg: 10, weight: 3 },
      gulp: { intent: 'attack+guard', dmg: 6, fx: [self('guard', { n: 6 })], weight: 2 },
    },
    opener: ['spit'] },
  { id: 'lampMoth', name: 'Lamp Moth', act: 2, tier: 'regular', hp: [12, 15], traits: ['swell'],
    question: 'Frail, but never alone: strike ALL of them at once.',
    moves: {
      flutter: { intent: 'attack', dmg: 3, hits: 2, weight: 3 },
      dust: { intent: 'debuff', fx: [onPlayer('fogbound', 1)], weight: 1, cooldown: 2 },
      singe: { intent: 'attack', dmg: 6, weight: 2 },
    } },
  { id: 'barnacleBrute', name: 'Barnacle Brute', act: 2, tier: 'regular', hp: [42, 48], traits: [],
    question: 'It cuts you back on every hit: strike rarely and hard, or let Brine do the work.',
    hooks: { onCombatStart: [self('status', { status: 'barnacled', n: 2 })] },
    moves: {
      slam: { intent: 'attack', dmg: 12, weight: 2 },
      crust: { intent: 'buff', fx: [self('status', { status: 'barnacled', n: 2 }), self('guard', { n: 8 })], weight: 2, cooldown: 1 },
      shove: { intent: 'attack+debuff', dmg: 8, fx: [onPlayer('soaked', 1)], weight: 2 },
    } },
  { id: 'harpoonWight', name: 'Harpoon Wight', act: 2, tier: 'elite', hp: [80, 84], traits: ['swell'],
    question: 'Guard cannot stop the harpoon: weaken or kill it while it takes aim.',
    moves: {
      reel: { intent: 'attack+guard', dmg: 7, fx: [self('guard', { n: 8 })] },
      aim: { intent: 'charging', next: 'throw' },
      throw: { intent: 'attack', dmg: 14, pierce: true },
    },
    pattern: ['reel', 'aim', 'throw'] },
  { id: 'broodHulk', name: 'Brood Hulk', act: 2, tier: 'elite', hp: [84, 90], traits: ['submerged'],
    question: 'It keeps hatching moths: kill the hulk, not the brood.',
    moves: {
      hatch: { intent: 'summon', fx: [{ op: 'summon', enemy: 'lampMoth', count: 2 }], weight: 3, cooldown: 2, alliesAtMost: 1 },
      crush: { intent: 'attack', dmg: 12, weight: 3 },
      shelter: { intent: 'guard', fx: [{ op: 'guard', n: 8, to: 'allies' }], weight: 1, alliesAtLeast: 1 },
    },
    opener: ['hatch'] },
  { id: 'motherOfHulls', name: 'Mother of Hulls', act: 2, tier: 'boss', hp: [108, 108], traits: ['stranded'],
    question: 'Her brood shields her and her crust cuts back: hit everything at once, and let Brine work.',
    moves: {
      brood: { intent: 'summon', fx: [{ op: 'summon', enemy: 'hullCrab', count: 2 }], weight: 3, cooldown: 2, alliesAtMost: 0 },
      encrust: { intent: 'buff+debuff', fx: [self('status', { status: 'barnacled', n: 1 }), { op: 'create', card: 'barnacleCrust', to: 'discard' }], weight: 1, cooldown: 1 },
      ram: { intent: 'attack', dmg: 11, weight: 2 },
    },
    opener: ['brood'],
    phase2: {
      name: 'Mother of Hulls, split open', traits: ['stranded', 'swell'],
      onEnter: [{ op: 'summon', enemy: 'hullCrab', count: 2 }, self('status', { status: 'barnacled', n: 1 })],
      moves: {
        bury: { intent: 'attack+debuff', dmg: 8, fx: [{ op: 'create', card: 'barnacleCrust', to: 'discard', count: 2 }], weight: 2 },
        shellstorm: { intent: 'attack', dmg: 3, hits: 3, weight: 3 },
        brood: { intent: 'summon', fx: [{ op: 'summon', enemy: 'hullCrab', count: 2 }], weight: 2, cooldown: 2, alliesAtMost: 0 },
      },
    } },
  { id: 'hullCrab', name: 'Hull Crab', act: 2, tier: 'minion', hp: [8, 10], traits: ['stranded'],
    question: 'Small, many and armoured: hit them all at once.',
    moves: {
      nip: { intent: 'attack', dmg: 4, weight: 2 },
      brace: { intent: 'guard', fx: [self('guard', { n: 5 })], weight: 1, cooldown: 1 },
    } },

  // ---- Act 3, the Deep ----
  { id: 'lanternAngler', name: 'Lantern Angler', act: 3, tier: 'regular', hp: [46, 52], traits: ['submerged'],
    question: 'Its lure shields the others: put the light out first.',
    moves: {
      lure: { intent: 'guard', fx: [{ op: 'guard', n: 10, to: 'allies' }], weight: 2, alliesAtLeast: 1, cooldown: 1 },
      bite: { intent: 'attack', dmg: 11, weight: 3 },
      glare: { intent: 'debuff', fx: [onPlayer('soaked', 2), onPlayer('rusted', 1)], weight: 1, cooldown: 2 },
    } },
  { id: 'tideRay', name: 'Tide Ray', act: 3, tier: 'regular', hp: [44, 50], traits: ['stranded'],
    question: 'It turns the tide on its own turn: read the forecast again after it acts.',
    moves: {
      reverse: { intent: 'debuff', fx: [{ op: 'turnTide' }, onPlayer('soaked', 2)], weight: 2, cooldown: 1 },
      sting: { intent: 'attack', dmg: 12, weight: 3 },
      glide: { intent: 'attack', dmg: 5, hits: 2, weight: 2 },
    } },
  { id: 'choirWisp', name: 'Choir Wisp', act: 3, tier: 'regular', hp: [36, 40], traits: ['swell'],
    question: 'Its hymn mends the others: silence it first.',
    moves: {
      hymn: { intent: 'buff', fx: [{ op: 'heal', n: 8, to: 'allies' }, { op: 'status', status: 'kindle', n: 1, to: 'allies' }], weight: 3, alliesAtLeast: 1 },
      wail: { intent: 'attack+debuff', dmg: 7, fx: [onPlayer('fogbound', 1)], weight: 2 },
      keen: { intent: 'attack', dmg: 10, weight: 2 },
    } },
  { id: 'moonfish', name: 'Moonfish', act: 3, tier: 'regular', hp: [50, 56], traits: ['submerged'],
    question: 'Every turn of the tide feeds it: hold the tide, or kill it fast.',
    hooks: { onTideTurn: [self('status', { status: 'kindle', n: 2 })] },
    moves: {
      gnash: { intent: 'attack', dmg: 8, weight: 3 },
      bloat: { intent: 'guard', fx: [self('guard', { n: 12 })], weight: 2, cooldown: 1 },
      lunge: { intent: 'attack', dmg: 4, hits: 3, weight: 2 },
    } },
  { id: 'abyssWarden', name: 'Abyss Warden', act: 3, tier: 'elite', hp: [110, 118], traits: ['submerged'],
    question: 'Its shell opens only at low tide: save your strikes for the ebb.',
    moves: {
      shell: { intent: 'guard', fx: [self('guard', { n: 22 })], weight: 3, tide: 'high' },
      quake: { intent: 'attack', dmg: 18, weight: 3, tide: 'low' },
      grind: { intent: 'attack', dmg: 7, hits: 2, weight: 1 },
    } },
  { id: 'undertow', name: 'The Undertow', act: 3, tier: 'boss', hp: [240, 240], traits: ['swell'],
    question: 'It holds and turns the tide at will: plan two tides ahead, and Guard every flood.',
    moves: {
      riptide: { intent: 'debuff', fx: [{ op: 'turnTide' }, onPlayer('rusted', 1)], weight: 2, cooldown: 1 },
      crash: { intent: 'attack', dmg: 16, weight: 3, tide: 'high' },
      drag: { intent: 'attack+debuff', dmg: 7, hits: 2, fx: [onPlayer('soaked', 1)], weight: 2 },
      stillwater: { intent: 'guard+buff', fx: [{ op: 'lockTide', n: 2 }, self('guard', { n: 12 })], weight: 1, cooldown: 3 },
    },
    opener: ['stillwater'],
    phase2: {
      name: 'The Undertow, risen', traits: ['swell', 'submerged'],
      onEnter: [{ op: 'lockTide', n: 1 }, self('status', { status: 'kindle', n: 3 })],
      moves: {
        still: { intent: 'guard+buff', fx: [{ op: 'lockTide', n: 1 }, self('guard', { n: 15 })] },
        drown: { intent: 'attack+debuff', dmg: 8, hits: 2, fx: [onPlayer('soaked', 2)] },
        gather: { intent: 'charging', next: 'heave' },
        heave: { intent: 'attack', dmg: 28 },
      },
      pattern: ['drown', 'gather', 'heave', 'still'],
    } },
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

/** Act names, shown on the chart, the act plate and the summary. */
export const ACT_NAMES = Object.freeze({ 1: 'The Shallows', 2: 'The Wreckfields', 3: 'The Deep' });

/** Encounters by act and kind: each is the list of enemies that appear together, left to right. */
export const ENCOUNTERS = Object.freeze({
  1: {
    easy: [['wreckCrab'], ['gullWraith', 'gullWraith'], ['brineLeech'], ['kelpStrangler']],
    hard: [['wreckCrab', 'kelpStrangler'], ['gullWraith', 'brineLeech', 'wreckCrab'], ['kelpStrangler', 'gullWraith'], ['brineLeech', 'wreckCrab', 'gullWraith']],
    elite: [['drownedBosun'], ['wreckCrab', 'drownedBosun']],
    boss: [['bellDiver']],
  },
  2: {
    easy: [['rustEel'], ['siltSpitter'], ['lampMoth', 'lampMoth', 'lampMoth']],
    hard: [['rustEel', 'lampMoth'], ['barnacleBrute'], ['siltSpitter', 'rustEel'], ['lampMoth', 'barnacleBrute', 'lampMoth'], ['lampMoth', 'lampMoth', 'siltSpitter']],
    elite: [['harpoonWight'], ['broodHulk']],
    boss: [['motherOfHulls']],
  },
  3: {
    easy: [['tideRay'], ['moonfish'], ['lampMoth', 'lanternAngler']],
    hard: [['lanternAngler', 'tideRay'], ['choirWisp', 'moonfish'], ['lampMoth', 'choirWisp', 'lanternAngler'], ['tideRay', 'choirWisp']],
    elite: [['abyssWarden'], ['harpoonWight', 'choirWisp']],
    boss: [['undertow']],
  },
});

/** A move effect on the enemy itself. */
function self(op, extra) {
  return { op, to: 'self', ...extra };
}

/** A status the move puts on the keeper. */
function onPlayer(status, n) {
  return { op: 'status', status, n, to: 'player' };
}

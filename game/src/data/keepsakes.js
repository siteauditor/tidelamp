// Keepsakes: objects the keeper carries for the whole run. Combat hooks (onCombatStart, onTurnStart,
// onTideTurn, onBurn, onEnemyDeath, onCombatEnd) hold plain effects the combat engine queues in acquisition
// order; `oncePerTurn` and `every` limit how often a hook fires; `run` holds bonuses the run layer reads
// (rest healing, shop prices, pearls, max HP).

const KEEPSAKES = [
  {
    id: 'tinLantern', name: 'Tin Lantern', rarity: 'starter', art: 'lamp',
    text: 'At the end of each combat, heal 5 HP.',
    hooks: { onCombatEnd: [{ op: 'heal', n: 5, to: 'self' }] },
  },
  {
    id: 'tideTable', name: 'Tide Table', rarity: 'common', art: 'chart',
    text: 'The first time the tide turns each turn, gain 3 Guard.',
    hooks: { onTideTurn: [{ op: 'guard', n: 3, to: 'self' }] }, oncePerTurn: true,
  },
  {
    id: 'saltCellar', name: 'Salt Cellar', rarity: 'common', art: 'jar',
    text: 'At the start of each combat, apply 2 Brine to ALL enemies.',
    hooks: { onCombatStart: [{ op: 'status', status: 'brine', n: 2, to: 'all' }] },
  },
  {
    id: 'emberBox', name: 'Ember Box', rarity: 'uncommon', art: 'flame',
    text: 'Every third card you burn adds a Spark to your hand.',
    hooks: { onBurn: [{ op: 'create', card: 'spark', to: 'hand' }] }, every: 3,
  },
  {
    id: 'corkFloat', name: 'Cork Float', rarity: 'rare', art: 'float',
    text: 'The first time you would die, survive at 1 HP instead. Once per run.',
    preventsDefeat: true,
  },
];

const BY_ID = new Map(KEEPSAKES.map((keepsake) => [keepsake.id, keepsake]));

/** A keepsake definition by id. Throws on an unknown id. */
export function getKeepsakeDef(id) {
  const def = BY_ID.get(id);
  if (!def) throw new Error(`keepsakes: unknown keepsake ${id}`);
  return def;
}

/** Every keepsake id, in catalogue order. */
export const KEEPSAKE_IDS = Object.freeze(KEEPSAKES.map((keepsake) => keepsake.id));

/** Keepsakes that rewards, treasure and shops may offer (never the starter). */
export function offerableKeepsakes() {
  return KEEPSAKES.filter((keepsake) => keepsake.rarity !== 'starter');
}

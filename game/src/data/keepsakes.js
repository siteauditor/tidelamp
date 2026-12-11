// Keepsakes: objects the keeper carries for the whole run. Combat hooks (onCombatStart, onTurnStart,
// onTurnEnd, onTideTurn, onBurn, onEnemyDeath, onCombatEnd) hold plain effects the combat engine queues in
// acquisition order; `oncePerTurn` and `every` limit how often a hook fires; `run` holds bonuses the run layer
// reads (max HP on pickup, rest healing, market prices). `glyph` is the ink icon stamped on the token.

const KEEPSAKES = [
  { id: 'tinLantern', name: 'Tin Lantern', rarity: 'starter', glyph: 'lantern',
    text: 'At the end of each combat, heal 5 HP.', hooks: { onCombatEnd: [{ op: 'heal', n: 5, to: 'self' }] } },

  // ---- common ----
  { id: 'tideTable', name: 'Tide Table', rarity: 'common', glyph: 'tideTable',
    text: 'The first time the tide turns each round, gain 3 Guard.', hooks: { onTideTurn: [{ op: 'guard', n: 3, to: 'self' }] }, oncePerTurn: true },
  { id: 'saltCellar', name: 'Salt Cellar', rarity: 'common', glyph: 'saltCellar',
    text: 'At the start of each combat, apply 2 Brine to ALL enemies.', hooks: { onCombatStart: [{ op: 'status', status: 'brine', n: 2, to: 'all' }] } },
  { id: 'conchShell', name: 'Conch Shell', rarity: 'common', glyph: 'conch',
    text: 'At the start of each combat, add a Seafoam to your hand.', hooks: { onCombatStart: [{ op: 'create', card: 'seafoam', to: 'hand' }] } },
  { id: 'oilFlask', name: 'Oil Flask', rarity: 'common', glyph: 'flask',
    text: 'At the start of each combat, add a Lamp Oil to your hand.', hooks: { onCombatStart: [{ op: 'create', card: 'lampOil', to: 'hand' }] } },
  { id: 'whaleRib', name: 'Whale Rib', rarity: 'common', glyph: 'rib',
    text: 'Raise your maximum HP by 8 when you take it.', run: { maxHp: 8 } },
  { id: 'starCompass', name: 'Star Compass', rarity: 'common', glyph: 'compass',
    text: 'Mending at a rest island heals 10 more HP.', run: { restHeal: 10 } },
  { id: 'hagglersKnot', name: 'Haggler\'s Knot', rarity: 'common', glyph: 'knot',
    text: 'Everything at the floating market costs 25% less.', run: { shopDiscount: 0.25 } },
  { id: 'gullFeather', name: 'Gull Feather', rarity: 'common', glyph: 'feather',
    text: 'At the start of each combat, draw 2 more cards.', hooks: { onCombatStart: [{ op: 'draw', n: 2 }] } },

  // ---- uncommon ----
  { id: 'tinderbox', name: 'Tinderbox', rarity: 'uncommon', glyph: 'tinderbox',
    text: 'Every third card you burn adds a Spark to your hand.', hooks: { onBurn: [{ op: 'create', card: 'spark', to: 'hand' }] }, every: 3 },
  { id: 'barnaclePlate', name: 'Barnacle Plate', rarity: 'uncommon', glyph: 'barnacled',
    text: 'At the start of each combat, gain 3 Barnacled.', hooks: { onCombatStart: [{ op: 'status', status: 'barnacled', n: 3, to: 'self' }] } },
  { id: 'moonCharm', name: 'Moon Charm', rarity: 'uncommon', glyph: 'tideHigh',
    text: 'At the start of each HIGH tide turn, gain 1 energy.', hooks: { onTurnStart: [{ op: 'energy', n: 1, tide: 'high' }] } },
  { id: 'driftglassLens', name: 'Driftglass Lens', rarity: 'uncommon', glyph: 'lens',
    text: 'At the start of each LOW tide turn, draw 1 more card.', hooks: { onTurnStart: [{ op: 'draw', n: 1, tide: 'low' }] } },
  { id: 'signalMirror', name: 'Signal Mirror', rarity: 'uncommon', glyph: 'mirror',
    text: 'At the start of each combat, apply 2 Soaked to ALL enemies.', hooks: { onCombatStart: [{ op: 'status', status: 'soaked', n: 2, to: 'all' }] } },
  { id: 'spareWicks', name: 'Spare Wicks', rarity: 'uncommon', glyph: 'wicks',
    text: 'Whenever you burn a card, gain 3 Guard.', hooks: { onBurn: [{ op: 'guard', n: 3, to: 'self' }] } },

  // ---- rare ----
  { id: 'corkFloat', name: 'Cork Float', rarity: 'rare', glyph: 'cork',
    text: 'The first time you would die, survive at 1 HP instead. Once per run.', preventsDefeat: true },
  { id: 'stormGlass', name: 'Storm Glass', rarity: 'rare', glyph: 'stormGlass',
    text: 'The first time the tide turns each round, gain 1 energy.', hooks: { onTideTurn: [{ op: 'energy', n: 1 }] }, oncePerTurn: true },
  { id: 'anchorStone', name: 'Anchor Stone', rarity: 'rare', glyph: 'anchor',
    text: 'At the end of your turn, if you have no Guard, gain 6 Guard.', hooks: { onTurnEnd: [{ op: 'guard', n: 6, to: 'self', when: 'noGuard' }] } },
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

/** How often each rarity turns up in an offer. */
export const KEEPSAKE_WEIGHTS = Object.freeze({ common: 5, uncommon: 3, rare: 1 });

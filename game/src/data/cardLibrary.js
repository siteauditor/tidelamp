// Every card in Tidelamp: its cost, type, rarity, archetype, the ordered effects it resolves and the rules
// text the card face prints. Effects are plain data read by combat/cardEffects.js. `tide: 'high'` marks a
// Flow bonus and `tide: 'low'` an Ebb bonus; an upgrade (`up`) overrides any field of the base card.
// Text tokens: {n0} is effect 0's amount after live modifiers, {h0} its hit count.

/** Card types and the colour role each maps to in the design system. */
export const CARD_TYPES = Object.freeze({ attack: 'Attack', skill: 'Skill', power: 'Power', junk: 'Flotsam' });
export const RARITIES = Object.freeze(['basic', 'common', 'uncommon', 'rare']);
/** The four archetypes plus neutral cards and glue cards that pay off two at once. */
export const ARCHETYPES = Object.freeze({
  surge: 'Surge',
  salvage: 'Salvage',
  brine: 'Brine and Soak',
  lamp: 'Lamp',
  glue: 'Crossing',
  neutral: 'Keeper',
});

const CARDS = [
  // ---- the keeper's starting kit ----
  {
    id: 'oarStrike', name: 'Oar Strike', type: 'attack', rarity: 'basic', arche: 'neutral', cost: 1, target: 'enemy',
    art: 'oar', fx: [{ op: 'attack', n: 6 }], text: 'Deal {n0} damage.',
    up: { fx: [{ op: 'attack', n: 9 }] },
  },
  {
    id: 'shellGuard', name: 'Shell Guard', type: 'skill', rarity: 'basic', arche: 'neutral', cost: 1,
    art: 'shell', fx: [{ op: 'guard', n: 5 }], text: 'Gain {n0} Guard.',
    up: { fx: [{ op: 'guard', n: 8 }] },
  },
  {
    id: 'tideBell', name: 'Tide Bell', type: 'skill', rarity: 'basic', arche: 'surge', cost: 1,
    art: 'bell', fx: [{ op: 'guard', n: 3 }, { op: 'turnTide' }, { op: 'draw', n: 1 }],
    text: 'Gain {n0} Guard. Turn the tide. Draw {n2} card.',
    up: { cost: 0 },
  },

  // ---- Surge: Flow bursts and tide-turning engines ----
  {
    id: 'crestbreaker', name: 'Crestbreaker', type: 'attack', rarity: 'common', arche: 'surge', cost: 1, target: 'enemy',
    art: 'wave', fx: [{ op: 'attack', n: 7 }, { op: 'attack', n: 5, tide: 'high' }],
    text: 'Deal {n0} damage.\nFlow: deal {n1} more.',
    up: { fx: [{ op: 'attack', n: 9 }, { op: 'attack', n: 6, tide: 'high' }] },
  },
  {
    id: 'ripCurrent', name: 'Rip Current', type: 'attack', rarity: 'common', arche: 'surge', cost: 1, target: 'enemy',
    art: 'spiral', fx: [{ op: 'attack', n: 3, hits: 2 }, { op: 'attack', n: 3, tide: 'high' }],
    text: 'Deal {n0} damage {h0} times.\nFlow: once more.',
    up: { fx: [{ op: 'attack', n: 4, hits: 2 }, { op: 'attack', n: 4, tide: 'high' }] },
  },
  {
    id: 'springTide', name: 'Spring Tide', type: 'skill', rarity: 'common', arche: 'surge', cost: 0,
    art: 'moon', fx: [{ op: 'turnTide' }, { op: 'draw', n: 1 }], text: 'Turn the tide. Draw {n1} card.',
    up: { fx: [{ op: 'turnTide' }, { op: 'draw', n: 2 }], text: 'Turn the tide. Draw {n1} cards.' },
  },
  {
    id: 'moonpull', name: 'Moonpull', type: 'power', rarity: 'uncommon', arche: 'surge', cost: 1,
    art: 'moon', power: { onTideTurn: [{ op: 'attack', n: 3, to: 'random' }] },
    text: 'Whenever the tide turns, deal {p0} damage to a random enemy.',
    up: { power: { onTideTurn: [{ op: 'attack', n: 5, to: 'random' }] } },
  },
  {
    id: 'stormSurge', name: 'Storm Surge', type: 'attack', rarity: 'uncommon', arche: 'surge', cost: 'X', target: 'enemy',
    art: 'storm', fx: [{ op: 'attack', n: 5, hits: 'X' }, { op: 'attack', n: 5, tide: 'high' }],
    text: 'Deal {n0} damage X times.\nFlow: once more.',
    up: { fx: [{ op: 'attack', n: 7, hits: 'X' }, { op: 'attack', n: 7, tide: 'high' }] },
  },

  // ---- Salvage: Ebb guard, draw and recovery ----
  {
    id: 'lowWater', name: 'Low Water', type: 'skill', rarity: 'common', arche: 'salvage', cost: 1,
    art: 'shell', fx: [{ op: 'guard', n: 7 }, { op: 'draw', n: 1, tide: 'low' }],
    text: 'Gain {n0} Guard.\nEbb: draw {n1} card.',
    up: { fx: [{ op: 'guard', n: 10 }, { op: 'draw', n: 1, tide: 'low' }] },
  },
  {
    id: 'beachcomb', name: 'Beachcomb', type: 'skill', rarity: 'common', arche: 'salvage', cost: 0,
    art: 'hook', fx: [{ op: 'recover', from: 'discard' }, { op: 'energy', n: 1, tide: 'low' }],
    text: 'Return the top card of your discard pile to your hand.\nEbb: gain {n1} energy.',
    up: { fx: [{ op: 'recover', from: 'discard' }, { op: 'energy', n: 1, tide: 'low' }, { op: 'guard', n: 3 }],
      text: 'Return the top card of your discard pile to your hand. Gain {n2} Guard.\nEbb: gain {n1} energy.' },
  },
  {
    id: 'driftnet', name: 'Driftnet', type: 'attack', rarity: 'common', arche: 'salvage', cost: 1, target: 'enemy',
    art: 'net', fx: [{ op: 'attack', n: 6 }, { op: 'guard', n: 5, tide: 'low' }],
    text: 'Deal {n0} damage.\nEbb: gain {n1} Guard.',
    up: { fx: [{ op: 'attack', n: 8 }, { op: 'guard', n: 7, tide: 'low' }] },
  },
  {
    id: 'tidepool', name: 'Tidepool', type: 'power', rarity: 'uncommon', arche: 'salvage', cost: 1,
    art: 'pool', power: { onTurnStart: [{ op: 'guard', n: 6, tide: 'low' }] },
    text: 'At the start of each LOW tide turn, gain {p0} Guard.',
    up: { power: { onTurnStart: [{ op: 'guard', n: 9, tide: 'low' }] } },
  },

  // ---- Brine and Soak: stacking damage over time and amplification ----
  {
    id: 'saltSpray', name: 'Salt Spray', type: 'attack', rarity: 'common', arche: 'brine', cost: 1, target: 'enemy',
    art: 'drop', fx: [{ op: 'attack', n: 4 }, { op: 'status', status: 'brine', n: 3 }],
    text: 'Deal {n0} damage. Apply {n1} Brine.',
    up: { fx: [{ op: 'attack', n: 5 }, { op: 'status', status: 'brine', n: 4 }] },
  },
  {
    id: 'drench', name: 'Drench', type: 'skill', rarity: 'common', arche: 'brine', cost: 1, target: 'enemy',
    art: 'drop', fx: [{ op: 'status', status: 'soaked', n: 2 }, { op: 'status', status: 'brine', n: 2 }],
    text: 'Apply {n0} Soaked and {n1} Brine.',
    up: { fx: [{ op: 'status', status: 'soaked', n: 3 }, { op: 'status', status: 'brine', n: 3 }] },
  },
  {
    id: 'bilgePump', name: 'Bilge Pump', type: 'skill', rarity: 'common', arche: 'brine', cost: 1,
    art: 'pump', fx: [{ op: 'guard', n: 4 }, { op: 'status', status: 'brine', n: 2, to: 'all' }],
    text: 'Gain {n0} Guard. Apply {n1} Brine to ALL enemies.',
    up: { fx: [{ op: 'guard', n: 6 }, { op: 'status', status: 'brine', n: 3, to: 'all' }] },
  },
  {
    id: 'brineLash', name: 'Brine Lash', type: 'attack', rarity: 'uncommon', arche: 'brine', cost: 1, target: 'enemy',
    art: 'whip', fx: [{ op: 'attack', n: 3, per: 'targetBrine', each: 2 }],
    text: 'Deal {n0} damage, plus 2 for each Brine on the target.',
    up: { fx: [{ op: 'attack', n: 5, per: 'targetBrine', each: 3 }],
      text: 'Deal {n0} damage, plus 3 for each Brine on the target.' },
  },

  // ---- Lamp: burn cards for Kindle, big lantern payoffs ----
  {
    id: 'wickTrim', name: 'Wick Trim', type: 'skill', rarity: 'common', arche: 'lamp', cost: 0,
    art: 'flame', fx: [{ op: 'burnMoored', then: [{ op: 'status', status: 'kindle', n: 2, to: 'self' }] }],
    text: 'Burn your moored card. If you do, gain {t0} Kindle.',
    up: { fx: [{ op: 'burnMoored', then: [{ op: 'status', status: 'kindle', n: 3, to: 'self' }, { op: 'draw', n: 1 }] }],
      text: 'Burn your moored card. If you do, gain {t0} Kindle and draw 1 card.' },
  },
  {
    id: 'flareShot', name: 'Flare Shot', type: 'attack', rarity: 'common', arche: 'lamp', cost: 1, target: 'enemy', burn: true,
    art: 'flare', fx: [{ op: 'attack', n: 11 }], text: 'Deal {n0} damage. Burn.',
    up: { fx: [{ op: 'attack', n: 15 }] },
  },
  {
    id: 'wickmaster', name: 'Wickmaster', type: 'power', rarity: 'uncommon', arche: 'lamp', cost: 1,
    art: 'lamp', power: { onBurn: [{ op: 'status', status: 'kindle', n: 1, to: 'self' }] },
    text: 'Whenever a card is burnt, gain {p0} Kindle.',
    up: { cost: 0 },
  },
  {
    id: 'lanternSwing', name: 'Lantern Swing', type: 'attack', rarity: 'uncommon', arche: 'lamp', cost: 2, target: 'enemy',
    art: 'lamp', fx: [{ op: 'attack', n: 6, per: 'ash', each: 3 }],
    text: 'Deal {n0} damage, plus 3 for each card in your Ash.',
    up: { fx: [{ op: 'attack', n: 8, per: 'ash', each: 4 }], text: 'Deal {n0} damage, plus 4 for each card in your Ash.' },
  },

  // ---- crossings: glue that pays two archetypes ----
  {
    id: 'steamVent', name: 'Steam Vent', type: 'attack', rarity: 'uncommon', arche: 'glue', cost: 1, target: 'enemy',
    art: 'steam', fx: [{ op: 'attack', n: 6 }, { op: 'status', status: 'brine', n: 3, tide: 'high' }, { op: 'status', status: 'soaked', n: 2, tide: 'low' }],
    text: 'Deal {n0} damage.\nFlow: apply {n1} Brine.\nEbb: apply {n2} Soaked.',
    up: { fx: [{ op: 'attack', n: 8 }, { op: 'status', status: 'brine', n: 4, tide: 'high' }, { op: 'status', status: 'soaked', n: 3, tide: 'low' }] },
  },
  {
    id: 'lamplitTide', name: 'Lamplit Tide', type: 'skill', rarity: 'uncommon', arche: 'glue', cost: 1,
    art: 'lamp', fx: [{ op: 'turnTide' }, { op: 'status', status: 'kindle', n: 1, to: 'self' }],
    text: 'Turn the tide. Gain {n1} Kindle.',
    up: { fx: [{ op: 'turnTide' }, { op: 'status', status: 'kindle', n: 1, to: 'self' }, { op: 'guard', n: 5 }],
      text: 'Turn the tide. Gain {n1} Kindle and {n2} Guard.' },
  },

  // ---- rares ----
  {
    id: 'kingTide', name: 'King Tide', type: 'power', rarity: 'rare', arche: 'surge', cost: 2,
    art: 'crown', power: { always: 'bothTides' }, text: 'Your Flow and Ebb bonuses apply at every tide.',
    up: { cost: 1 },
  },
  {
    id: 'farBeacon', name: 'Far Beacon', type: 'attack', rarity: 'rare', arche: 'lamp', cost: 3, target: 'enemy', burn: true,
    art: 'beacon', costLess: { per: 'ash', each: 2 }, fx: [{ op: 'attack', n: 26 }],
    text: 'Costs 1 less for every 2 cards in your Ash. Deal {n0} damage. Burn.',
    up: { fx: [{ op: 'attack', n: 34 }] },
  },

  // ---- created during combat (flagged temp, removed at the end) ----
  {
    id: 'spark', name: 'Spark', type: 'attack', rarity: 'basic', arche: 'lamp', cost: 0, target: 'enemy', burn: true, token: true,
    art: 'flame', fx: [{ op: 'attack', n: 4 }], text: 'Deal {n0} damage. Burn.',
    up: { fx: [{ op: 'attack', n: 6 }] },
  },
  {
    id: 'barnacleCrust', name: 'Barnacle Crust', type: 'junk', rarity: 'basic', arche: 'neutral', cost: 'none', token: true,
    art: 'barnacle', unplayable: true, inHandAtTurnEnd: [{ op: 'loseHp', n: 2 }],
    text: 'Unplayable. If this is in your hand at the end of your turn, lose {e0} HP.',
    up: {},
  },
];

const BY_ID = new Map(CARDS.map((card) => [card.id, card]));

/** Every card id, in library order. */
export const CARD_IDS = Object.freeze(CARDS.map((card) => card.id));

/** The card's definition, upgraded when `up` is true. Throws on an unknown id. */
export function getCardDef(id, up = false) {
  const base = BY_ID.get(id);
  if (!base) throw new Error(`cardLibrary: unknown card ${id}`);
  if (!up) return base;
  return { ...base, ...base.up, name: `${base.name}+`, upgraded: true };
}

/** Whether a card can be upgraded (every card can, unless it is flotsam). */
export function canUpgrade(id) {
  return BY_ID.get(id)?.type !== 'junk';
}

/** Cards a reward or shop may offer: no tokens, no basics. */
export function draftableCards() {
  return CARDS.filter((card) => !card.token && card.rarity !== 'basic');
}

/** The ten-card deck every run starts with. */
export const STARTING_DECK = Object.freeze([
  'oarStrike', 'oarStrike', 'oarStrike', 'oarStrike', 'oarStrike',
  'shellGuard', 'shellGuard', 'shellGuard', 'shellGuard',
  'tideBell',
]);
